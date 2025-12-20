import React, { useState, useCallback, useRef, useEffect } from 'react';
import CodeMirror from '@uiw/react-codemirror';
import { json } from '@codemirror/lang-json';
import { javascript } from '@codemirror/lang-javascript';
import { java } from '@codemirror/lang-java';
import { sql } from '@codemirror/lang-sql';
import { python } from '@codemirror/lang-python';
import { markdown } from '@codemirror/lang-markdown';
import { oneDark } from '@codemirror/theme-one-dark';
import { githubLight } from '@uiw/codemirror-theme-github';
import { EditorView, keymap, Decoration, DecorationSet } from '@codemirror/view';
import { placeholder as placeholderExt } from '@codemirror/view';
import { search, highlightSelectionMatches, searchKeymap } from '@codemirror/search';
import { defaultKeymap } from '@codemirror/commands';
import { Extension, StateField, StateEffect } from '@codemirror/state';

import { 
  SupportedLanguage, 
  detectLanguage, 
  getLanguageDisplayName, 
  getSupportedLanguages 
} from '../utils/languageDetector';

// StateEffect 定义
const addHighlights = StateEffect.define<{ from: number; to: number }[]>();
const clearHighlights = StateEffect.define();

// 搜索高亮状态字段
const searchHighlightField = StateField.define<DecorationSet>({
  create() {
    return Decoration.none;
  },
  update(highlights, tr) {
    highlights = highlights.map(tr.changes);
    for (let effect of tr.effects) {
      if (effect.is(addHighlights)) {
        const decorations = effect.value.map(({ from, to }) =>
          Decoration.mark({
            class: 'cm-search-highlight'
          }).range(from, to)
        );
        highlights = Decoration.set(decorations);
      } else if (effect.is(clearHighlights)) {
        highlights = Decoration.none;
      }
    }
    return highlights;
  },
  provide: f => EditorView.decorations.from(f)
});

interface Props {
  value: string;
  onChange: (value: string) => void;
  isPopup?: boolean;
  isSticky?: boolean;
  theme?: 'dark' | 'light';
  fontSize?: number;
  language?: SupportedLanguage;
  autoDetectLanguage?: boolean;
  showAlert?: (options: {
    type?: 'info' | 'warning' | 'error' | 'success';
    message: string;
    onConfirm?: () => void;
    confirmText?: string;
  }) => void;
}

export default function MultiLanguageEditor({ 
  value, 
  onChange, 
  isPopup = false, 
  isSticky = false, 
  theme = 'dark',
  fontSize = 13,
  language: initialLanguage,
  autoDetectLanguage = true,
  showAlert 
}: Props) {
  // 语言检测和设置
  const [currentLanguage, setCurrentLanguage] = useState<SupportedLanguage>(() => {
    if (initialLanguage) return initialLanguage;
    if (autoDetectLanguage && value && value.trim()) return detectLanguage(value);
    return 'plaintext'; // 默认语言改为Plain Text
  });
  const [manualLanguageOverride, setManualLanguageOverride] = useState(false);

  // 其他状态
  const [isHovered, setIsHovered] = useState(false);
  const [copySuccess, setCopySuccess] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [showReplace, setShowReplace] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [searchCaseSensitive, setSearchCaseSensitive] = useState(false);
  const [searchRegex, setSearchRegex] = useState(false);
  const [currentMatch, setCurrentMatch] = useState(0);
  const [totalMatches, setTotalMatches] = useState(0);
  const [showLanguageSelector, setShowLanguageSelector] = useState(false);
  const [wrap, setWrap] = useState(true); // 添加自动换行状态
  // 移除了复杂的自动跳转和阻止搜索逻辑，简化搜索功能

  const editorRef = useRef<any>(null);
  const editorId = useRef(`editor-${Math.random().toString(36).substr(2, 9)}`);

  // 获取编辑器视图实例
  const getEditorView = useCallback((): EditorView | null => {
    if (editorRef.current && editorRef.current.view) {
      return editorRef.current.view;
    }
    return null;
  }, []);

  // 搜索功能
  const performSearch = useCallback((text: string, caseSensitive: boolean, useRegex: boolean, direction: 'next' | 'prev' = 'next') => {
    const view = getEditorView();
    if (!view || !text.trim()) return;

    const doc = view.state.doc;
    const content = doc.toString();
    
    try {
      let regex: RegExp;
      const flags = caseSensitive ? 'g' : 'gi';
      
      if (useRegex) {
        regex = new RegExp(text, flags);
      } else {
        const escapedText = text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        regex = new RegExp(escapedText, flags);
      }

      const matches: { from: number; to: number }[] = [];
      let match;
      
      while ((match = regex.exec(content)) !== null) {
        matches.push({ from: match.index, to: match.index + match[0].length });
        if (!regex.global) break;
      }

      setTotalMatches(matches.length);

      if (matches.length > 0) {
        // 获取当前光标位置
        const currentPos = view.state.selection.main.head;
        let targetIndex = 0;

        if (direction === 'next') {
          // 查找当前位置之后的第一个匹配项
          targetIndex = matches.findIndex(match => match.from > currentPos);
          if (targetIndex === -1) {
            // 如果没有找到，回到第一个匹配项
            targetIndex = 0;
          }
        } else {
          // 查找当前位置之前的最后一个匹配项
          for (let i = matches.length - 1; i >= 0; i--) {
            if (matches[i].from < currentPos) {
              targetIndex = i;
              break;
            }
          }
          // 如果没有找到，跳到最后一个匹配项
          if (targetIndex === 0 && matches[0].from >= currentPos) {
            targetIndex = matches.length - 1;
          }
        }

        const targetMatch = matches[targetIndex];
        if (targetMatch) {
          // 合并高亮和选择操作为单次dispatch
          view.dispatch({
            effects: addHighlights.of(matches),
            selection: { anchor: targetMatch.from, head: targetMatch.to },
            scrollIntoView: true
          });
          setCurrentMatch(targetIndex + 1);
        }
      } else {
        // 清除高亮
        view.dispatch({
          effects: clearHighlights.of(null)
        });
        setCurrentMatch(0);
      }
    } catch (error) {
      console.error('Search error:', error);
      setTotalMatches(0);
      setCurrentMatch(0);
    }
  }, [getEditorView]);



  // 关闭搜索
  const closeSearch = useCallback(() => {
    setShowSearch(false);
    setShowReplace(false);
    setSearchText('');
    setReplaceText('');
    setCurrentMatch(0);
    setTotalMatches(0);
    
    // 清除高亮
    const view = getEditorView();
    if (view) {
      view.dispatch({
        effects: clearHighlights.of(null)
      });
      // 重新聚焦编辑器
      view.focus();
    }
  }, [getEditorView]);

  // 处理搜索快捷键
  const handleSearch = useCallback(() => {
    if (!showSearch) {
      // 未显示搜索框，显示纯搜索框
      setShowSearch(true);
      setShowReplace(false);
      
      // 聚焦到搜索框
      setTimeout(() => {
        const searchInput = document.querySelector(`.search-input-${editorId.current}`) as HTMLInputElement;
        if (searchInput) {
          searchInput.focus();
          searchInput.select();
        }
      }, 100);
    } else if (showReplace) {
      // 当前显示搜索+替换，切换到纯搜索
      setShowReplace(false);
    } else {
      // 当前显示纯搜索，关闭搜索
      closeSearch();
    }
  }, [showSearch, showReplace, closeSearch]);

  // 处理替换快捷键
  const handleReplaceShortcut = useCallback(() => {
    if (!showSearch) {
      // 未显示搜索框，显示搜索+替换框
      setShowSearch(true);
      setShowReplace(true);
      
      // 聚焦到搜索框
      setTimeout(() => {
        const searchInput = document.querySelector(`.search-input-${editorId.current}`) as HTMLInputElement;
        if (searchInput) {
          searchInput.focus();
          searchInput.select();
        }
      }, 100);
    } else if (!showReplace) {
      // 显示纯搜索，切换到搜索+替换
      setShowReplace(true);
    } else {
      // 当前显示搜索+替换，关闭搜索
      closeSearch();
    }
  }, [showSearch, showReplace, closeSearch]);

  // 全局快捷键处理
  const handleGlobalKeyDown = useCallback((e: KeyboardEvent) => {
    // 首先检查是否是我们要处理的快捷键，如果是则立即阻止默认行为
    const isSearchShortcut = (e.ctrlKey || e.metaKey) && e.key === 'f' && !e.shiftKey && !e.altKey;
    const isReplaceShortcut = (e.ctrlKey || e.metaKey) && e.key === 'r' && !e.shiftKey && !e.altKey;
    const isEscapeShortcut = e.key === 'Escape' && showSearch;
    
    if (isSearchShortcut || isReplaceShortcut || isEscapeShortcut) {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
    }
    
    // 检查焦点是否在当前编辑器实例中
    const view = getEditorView();
    if (!view) return;
    
    const activeElement = document.activeElement;
    const editorContainer = view.dom.closest('.cm-editor')?.parentElement;
    
    // 检查是否在搜索输入框中
    const isInSearchInput = activeElement && 
      (activeElement.classList.contains('custom-search-input') || 
       activeElement.classList.contains(`search-input-${editorId.current}`));
    
    // 浮动便签模式：简化焦点检测，优先保证功能可用性
    if (isSticky) {
      // 临时调试信息
      if (isSearchShortcut || isReplaceShortcut) {
        console.log('浮动便签快捷键调试:', {
          key: e.key,
          activeElement: activeElement?.tagName,
          activeElementClass: activeElement?.className,
          isInSearchInput,
          viewHasFocus: view.hasFocus
        });
      }
      
      // 浮动便签模式下，只要不是在其他输入框中，就允许快捷键
      const isInOtherInput = activeElement && (
        activeElement.tagName === 'INPUT' ||
        activeElement.tagName === 'TEXTAREA' ||
        (activeElement instanceof HTMLElement && activeElement.contentEditable === 'true')
      ) && !isInSearchInput && !activeElement.closest('.cm-editor');
      
      if (isInOtherInput && !isEscapeShortcut) {
        console.log('浮动便签: 在其他输入框中，跳过快捷键');
        return; // 在其他输入控件中，不处理快捷键
      }
      // 浮动便签模式下，其他情况都允许快捷键
      console.log('浮动便签: 允许处理快捷键');
    } else {
      // 普通编辑器模式：使用精确的容器检测
      const isInCurrentEditor = view.hasFocus || 
        (activeElement && editorContainer && editorContainer.contains(activeElement)) ||
        isInSearchInput;
      
      if (!isInCurrentEditor && !isEscapeShortcut) {
        return;
      }
    }
    
    // 处理快捷键
    if (isSearchShortcut) {
      handleSearch();
    } else if (isReplaceShortcut) {
      handleReplaceShortcut();
    } else if (isEscapeShortcut) {
      closeSearch();
    }
  }, [handleSearch, handleReplaceShortcut, closeSearch, showSearch, getEditorView, isSticky]);

  // 添加全局键盘事件监听
  useEffect(() => {
    document.addEventListener('keydown', handleGlobalKeyDown, true);
    return () => {
      document.removeEventListener('keydown', handleGlobalKeyDown, true);
    };
  }, [handleGlobalKeyDown]);

  // 搜索导航功能
  const handleFindNext = useCallback(() => {
    const view = getEditorView();
    if (!view || !searchText.trim() || totalMatches === 0) {
      performSearch(searchText, searchCaseSensitive, searchRegex, 'next');
      return;
    }

    // 如果已经有搜索结果，直接导航到下一个
    const doc = view.state.doc;
    const content = doc.toString();
    
    try {
      let regex: RegExp;
      const flags = searchCaseSensitive ? 'g' : 'gi';
      
      if (searchRegex) {
        regex = new RegExp(searchText, flags);
      } else {
        const escapedText = searchText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        regex = new RegExp(escapedText, flags);
      }

      const matches: { from: number; to: number }[] = [];
      let match;
      
      while ((match = regex.exec(content)) !== null) {
        matches.push({ from: match.index, to: match.index + match[0].length });
        if (!regex.global) break;
      }

      if (matches.length > 0) {
        const currentPos = view.state.selection.main.head;
        let nextIndex = matches.findIndex(match => match.from > currentPos);
        
        if (nextIndex === -1) {
          // 如果当前位置后没有匹配项，回到第一个
          nextIndex = 0;
        }

        const targetMatch = matches[nextIndex];
        view.dispatch({
          selection: { anchor: targetMatch.from, head: targetMatch.to },
          scrollIntoView: true
        });
        setCurrentMatch(nextIndex + 1);
      }
    } catch (error) {
      console.error('Find next error:', error);
    }
  }, [searchText, searchCaseSensitive, searchRegex, getEditorView, totalMatches, performSearch]);

  const handleFindPrev = useCallback(() => {
    const view = getEditorView();
    if (!view || !searchText.trim() || totalMatches === 0) {
      performSearch(searchText, searchCaseSensitive, searchRegex, 'prev');
      return;
    }

    // 如果已经有搜索结果，直接导航到上一个
    const doc = view.state.doc;
    const content = doc.toString();
    
    try {
      let regex: RegExp;
      const flags = searchCaseSensitive ? 'g' : 'gi';
      
      if (searchRegex) {
        regex = new RegExp(searchText, flags);
      } else {
        const escapedText = searchText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        regex = new RegExp(escapedText, flags);
      }

      const matches: { from: number; to: number }[] = [];
      let match;
      
      while ((match = regex.exec(content)) !== null) {
        matches.push({ from: match.index, to: match.index + match[0].length });
        if (!regex.global) break;
      }

      if (matches.length > 0) {
        const currentPos = view.state.selection.main.head;
        let prevIndex = -1;
        
        // 找到当前位置之前的最后一个匹配项
        for (let i = matches.length - 1; i >= 0; i--) {
          if (matches[i].from < currentPos) {
            prevIndex = i;
            break;
          }
        }
        
        if (prevIndex === -1) {
          // 如果当前位置前没有匹配项，跳到最后一个
          prevIndex = matches.length - 1;
        }

        const targetMatch = matches[prevIndex];
        view.dispatch({
          selection: { anchor: targetMatch.from, head: targetMatch.to },
          scrollIntoView: true
        });
        setCurrentMatch(prevIndex + 1);
      }
    } catch (error) {
      console.error('Find prev error:', error);
    }
  }, [searchText, searchCaseSensitive, searchRegex, getEditorView, totalMatches, performSearch]);

  // 搜索文本变化处理
  const handleSearchTextChange = useCallback((newText: string) => {
    setSearchText(newText);
  }, []);

  // 当搜索选项变化时重新搜索
  useEffect(() => {
    if (searchText.trim()) {
      const timeoutId = setTimeout(() => {
        performSearch(searchText, searchCaseSensitive, searchRegex, 'next');
      }, 200);
      
      return () => clearTimeout(timeoutId);
    } else {
      // 清空搜索时清除高亮
      const view = getEditorView();
      if (view) {
        view.dispatch({
          effects: clearHighlights.of(null)
        });
      }
      setCurrentMatch(0);
      setTotalMatches(0);
    }
  }, [searchCaseSensitive, searchRegex, searchText, performSearch, getEditorView]);

  // 替换功能
  const handleReplace = useCallback(() => {
    if (!searchText.trim()) return;
    
    const flags = searchCaseSensitive ? 'g' : 'gi';
    let regex: RegExp;
    
    try {
      if (searchRegex) {
        regex = new RegExp(searchText, flags);
      } else {
        const escapedSearch = searchText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        regex = new RegExp(escapedSearch, flags);
      }
      
      const newValue = value.replace(regex, replaceText);
      const matches = value.match(regex);
      const matchCount = matches ? matches.length : 0;
      
      if (matchCount > 0) {
        onChange(newValue);
        if (showAlert) {
          showAlert({
            type: 'success',
            message: `Replaced ${matchCount} matches`,
            confirmText: 'OK'
          });
        }
      } else {
        if (showAlert) {
          showAlert({
            type: 'info',
            message: 'No matches found',
            confirmText: 'OK'
          });
        }
      }
    } catch (error) {
      if (showAlert) {
        showAlert({
          type: 'error',
          message: 'Search expression is incorrect',
          confirmText: 'OK'
        });
      }
    }
  }, [searchText, replaceText, searchCaseSensitive, searchRegex, value, onChange, showAlert]);

  // 获取匹配显示文本
  const getMatchDisplay = () => {
    if (!showSearch || !searchText.trim()) return '';
    if (totalMatches === 0) return 'No matches';
    return `${currentMatch}/${totalMatches}`;
  };

  // 自动检测语言
  useEffect(() => {
    if (autoDetectLanguage && value && value.trim() && !initialLanguage && !manualLanguageOverride) {
      const detected = detectLanguage(value);
      if (detected !== currentLanguage) {
        setCurrentLanguage(detected);
      }
    }
  }, [value, autoDetectLanguage, initialLanguage, currentLanguage, manualLanguageOverride]);

  // 手动设置语言的处理函数
  const handleLanguageChange = useCallback((language: SupportedLanguage) => {
    setCurrentLanguage(language);
    setManualLanguageOverride(true);
    setShowLanguageSelector(false);
  }, []);

  // 重置为自动检测模式的函数
  const resetToAutoDetect = useCallback(() => {
    setManualLanguageOverride(false);
    if (autoDetectLanguage && value) {
      const detected = detectLanguage(value);
      setCurrentLanguage(detected);
    }
  }, [autoDetectLanguage, value]);

  // 获取语言扩展
  const getLanguageExtension = useCallback((lang: SupportedLanguage): Extension[] => {
    switch (lang) {
      case 'javascript':
        return [javascript()];
      case 'java':
        return [java()];
      case 'sql':
        return [sql()];
      case 'python':
        return [python()];
      case 'json':
        return [json()];
      case 'markdown':
        return [markdown()];
      case 'plaintext':
      default:
        return []; // Plain text 不需要特殊语言扩展
    }
  }, []);

  // 点击空白处关闭语言选择器
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (showLanguageSelector) {
        const target = event.target as HTMLElement;
        if (!target.closest('.language-selector-container')) {
          setShowLanguageSelector(false);
        }
      }
    };

    if (showLanguageSelector) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => {
        document.removeEventListener('mousedown', handleClickOutside);
      };
    }
  }, [showLanguageSelector]);

  // 简单的格式化功能
  const handleFormat = useCallback(() => {
    if (!value || !value.trim()) return;

    try {
      let formatted = value;
      
      switch (currentLanguage) {
        case 'json':
          const parsed = JSON.parse(value);
          formatted = JSON.stringify(parsed, null, 2);
          break;
        case 'javascript':
          // 简单的JS格式化
          formatted = value
            .replace(/;/g, ';\n')
            .replace(/\{/g, ' {\n  ')
            .replace(/\}/g, '\n}')
            .replace(/,/g, ',\n  ')
            .split('\n')
            .map(line => line.trim())
            .filter(line => line.length > 0)
            .join('\n');
          break;
        case 'sql':
          // 简单的SQL格式化
          formatted = value
            .replace(/\b(SELECT|FROM|WHERE|AND|OR|ORDER BY|GROUP BY|HAVING|JOIN|INNER|LEFT|RIGHT|FULL|OUTER|UNION|INSERT|UPDATE|DELETE|CREATE|ALTER|DROP)\b/gi, 
              (match) => '\n' + match.toUpperCase())
            .replace(/,/g, ',\n  ')
            .split('\n')
            .map(line => line.trim())
            .filter(line => line.length > 0)
            .join('\n');
          break;
        case 'markdown':
          // 简单的Markdown格式化
          formatted = value
            .split('\n')
            .map(line => {
              const trimmed = line.trim();
              // 标题格式化
              if (trimmed.match(/^#+\s/)) {
                const level = trimmed.match(/^(#+)/)?.[1].length || 1;
                const text = trimmed.replace(/^#+\s*/, '').trim();
                return '#'.repeat(level) + ' ' + text;
              }
              // 列表格式化
              if (trimmed.match(/^[-*+]\s/)) {
                const text = trimmed.replace(/^[-*+]\s*/, '').trim();
                return '- ' + text;
              }
              // 有序列表格式化
              if (trimmed.match(/^\d+\.\s/)) {
                const text = trimmed.replace(/^\d+\.\s*/, '').trim();
                const match = line.match(/^(\s*)/);
                const indent = match ? match[1] : '';
                return indent + '1. ' + text;
              }
              return line;
            })
            .join('\n');
          break;
        case 'java':
          // 简化但实用的Java格式化
          const lines = value.split('\n');
          const formattedLines: string[] = [];
          let indentLevel = 0;
          
          for (let i = 0; i < lines.length; i++) {
            let line = lines[i].trim();
            
            // 跳过空行
            if (!line) {
              continue;
            }
            
            // 处理大括号缩进
            if (line.endsWith('}') || line === '}') {
              indentLevel = Math.max(0, indentLevel - 1);
            }
            
            // 应用缩进
            const indent = '    '.repeat(indentLevel);
            
            // 基本的空格规范化
            line = line
              .replace(/\s*\{\s*/g, ' {')
              .replace(/\s*\}\s*/g, '}')
              .replace(/\s*;\s*/g, ';')
              .replace(/\s*,\s*/g, ', ')
              .replace(/\s*\(\s*/g, '(')
              .replace(/\s*\)\s*/g, ')')
              .replace(/\s+=\s*/g, ' = ')
              .replace(/\s+/g, ' ')
              .trim();
            
            formattedLines.push(indent + line);
            
            // 处理左大括号后的缩进增加
            if (line.endsWith('{')) {
              indentLevel++;
            }
          }
          
          // 添加适当的空行
          const result: string[] = [];
          for (let i = 0; i < formattedLines.length; i++) {
            const line = formattedLines[i];
            const trimmed = line.trim();
            
            result.push(line);
            
            // 在某些结构后添加空行
            if (i < formattedLines.length - 1) {
              const nextLine = formattedLines[i + 1].trim();
              
              // import后添加空行
              if (trimmed.startsWith('import ') && !nextLine.startsWith('import ')) {
                result.push('');
              }
              // 类、方法声明后的}后添加空行
              else if (trimmed === '}' && nextLine && 
                      !nextLine.startsWith('}') && 
                      line.startsWith('    ') === false) { // 顶级结构
                result.push('');
              }
            }
          }
          
          formatted = result.join('\n');
          break;
        case 'python':
          // 改进的Python格式化
          formatted = value
            .split('\n')
            .map(line => line.trim())
            .filter(line => line.length > 0)
            .map((line, index, arr) => {
              let indentLevel = 0;
              
              // 计算缩进级别
              for (let i = 0; i < index; i++) {
                const prevLine = arr[i];
                if (prevLine.endsWith(':')) {
                  indentLevel++;
                }
                // 简单的反缩进检测
                if (prevLine.match(/^(return|break|continue|pass)\s*$/)) {
                  indentLevel = Math.max(0, indentLevel - 1);
                }
              }
              
              return '    '.repeat(indentLevel) + line;
            })
            .join('\n');
          break;
        // 其他语言保持原样
        default:
          // 基本的缩进整理
          formatted = value
            .split('\n')
            .map(line => line.trim())
            .join('\n');
      }
      
      onChange(formatted);
      
    } catch (error) {
      if (showAlert) {
        showAlert({
          type: 'error',
          message: `${getLanguageDisplayName(currentLanguage)} formatting failed: ${(error as Error).message}`,
          confirmText: 'OK'
        });
      }
    }
  }, [value, currentLanguage, onChange, showAlert]);

  // 压缩功能
  const handleCompress = useCallback(() => {
    if (!value || !value.trim()) return;

    try {
      if (currentLanguage === 'json') {
        const parsed = JSON.parse(value);
        const compressed = JSON.stringify(parsed);
        onChange(compressed);
      } else {
        // 对于其他语言，简单地移除多余的空白字符和换行
        const compressed = value
          .replace(/\s+/g, ' ')
          .replace(/\s*;\s*/g, ';')
          .replace(/\s*\{\s*/g, '{')
          .replace(/\s*\}\s*/g, '}')
          .replace(/\s*,\s*/g, ',')
          .trim();
        onChange(compressed);
      }
    } catch (error) {
      if (showAlert) {
        showAlert({
          type: 'error',
          message: `Compression failed: ${(error as Error).message}`,
          confirmText: 'OK'
        });
      }
    }
  }, [value, currentLanguage, onChange, showAlert]);

  // 复制功能
  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopySuccess(true);
      setTimeout(() => {
        setCopySuccess(false);
      }, 1500);
    } catch (error) {
      if (showAlert) {
        showAlert({
          type: 'error',
          message: 'Copy failed, please manually select and copy text',
          confirmText: 'OK'
        });
      }
    }
  }, [value, showAlert]);

  // 清空内容
  const handleClear = useCallback(() => {
    onChange('');
  }, [onChange]);

  // 主题样式
  const themeStyles = {
    dark: {
      background: '#282c34', // oneDark 经典背景色
      text: '#abb2bf', // oneDark 经典文本色
      textSecondary: '#5c6370', // oneDark 次要文本色
      buttonBg: 'rgba(60, 63, 65, 0.9)',
      buttonBorder: '#515658',
      primaryButton: '#61afef', // oneDark 蓝色
      successButton: '#98c379' // oneDark 绿色
    },
    light: {
      background: '#ffffff',
      text: '#24292e',
      textSecondary: '#6a737d',
      buttonBg: 'rgba(248, 249, 250, 0.95)',
      buttonBorder: '#e1e4e8',
      primaryButton: '#0366d6',
      successButton: '#28a745'
    }
  };

  const currentTheme = themeStyles[theme];

  // 主题配置完成

  // CodeMirror 扩展配置
  const extensions = [
    ...getLanguageExtension(currentLanguage),
    // 强制使用oneDark主题用于深色模式
    ...(theme === 'dark' ? [oneDark] : [githubLight]),
    // 添加自动换行支持
    wrap ? EditorView.lineWrapping : [],
    EditorView.theme({
      '&': {
        fontSize: `${fontSize}px`,
        fontFamily: '"JetBrains Mono", "Consolas", "Monaco", monospace',
        height: '100%',
        width: '100%',
        // 强制设置背景色
        backgroundColor: theme === 'dark' ? '#282c34' : '#ffffff'
      },
      '.cm-content': {
        padding: '8px',
        lineHeight: '1.6',
        minHeight: '100%',
        // 强制设置背景色
        backgroundColor: theme === 'dark' ? '#282c34' : '#ffffff'
      },
      '.cm-focused': {
        outline: 'none'
      },
      '.cm-editor': {
        borderRadius: '0',
        height: '100%',
        width: '100%',
        // 强制设置背景色
        backgroundColor: theme === 'dark' ? '#282c34' : '#ffffff'
      },
      '.cm-scroller': {
        fontFamily: '"JetBrains Mono", "Consolas", "Monaco", monospace',
        lineHeight: '1.6',
        // 强制设置背景色
        backgroundColor: theme === 'dark' ? '#282c34' : '#ffffff'
      },
      // 强制设置选中背景色为蓝色
      '.cm-selectionBackground, ::selection': {
        backgroundColor: theme === 'dark' ? '#264f78 !important' : '#b3d4fc !important',
        color: theme === 'dark' ? '#ffffff !important' : '#000000 !important'
      },
      '.cm-focused .cm-selectionBackground': {
        backgroundColor: theme === 'dark' ? '#264f78 !important' : '#b3d4fc !important',
        color: theme === 'dark' ? '#ffffff !important' : '#000000 !important'
      },
      '.cm-line::selection': {
        backgroundColor: theme === 'dark' ? '#264f78 !important' : '#b3d4fc !important',
        color: theme === 'dark' ? '#ffffff !important' : '#000000 !important'
      },
      '.cm-selectionMatch': {
        backgroundColor: theme === 'dark' ? '#264f78 !important' : '#b3d4fc !important',
        color: theme === 'dark' ? '#ffffff !important' : '#000000 !important'
      }
    }),
    searchHighlightField,
    keymap.of([
      ...defaultKeymap,
      {
        key: 'Ctrl-j',
        run: () => {
          handleFormat();
          return true;
        }
      },
      {
        key: 'Cmd-j',
        run: () => {
          handleFormat();
          return true;
        }
      },
      {
        key: 'Ctrl-k',
        run: () => {
          handleCompress();
          return true;
        }
      },
      {
        key: 'Cmd-k',
        run: () => {
          handleCompress();
          return true;
        }
      },
      {
        key: 'Ctrl-ArrowUp',
        run: (view) => {
          // 向上复制当前行
          const { state } = view;
          const { selection } = state;
          const line = state.doc.lineAt(selection.main.head);
          const lineText = line.text;
          const lineStart = line.from;
          
          // 在当前行前插入复制的行
          view.dispatch({
            changes: {
              from: lineStart,
              insert: lineText + '\n'
            },
            selection: {
              anchor: lineStart + lineText.length,
              head: lineStart + lineText.length
            }
          });
          
          return true;
        }
      },
      {
        key: 'Ctrl-ArrowDown',
        run: (view) => {
          // 向下复制当前行
          const { state } = view;
          const { selection } = state;
          const line = state.doc.lineAt(selection.main.head);
          const lineText = line.text;
          const lineEnd = line.to;
          
          // 在当前行后插入复制的行
          view.dispatch({
            changes: {
              from: lineEnd,
              insert: '\n' + lineText
            },
            selection: {
              anchor: lineEnd + 1 + lineText.length,
              head: lineEnd + 1 + lineText.length
            }
          });
          
          return true;
        }
      },
      {
        key: 'Cmd-ArrowUp',
        run: (view) => {
          // Mac版本向上复制当前行
          const { state } = view;
          const { selection } = state;
          const line = state.doc.lineAt(selection.main.head);
          const lineText = line.text;
          const lineStart = line.from;
          
          // 在当前行前插入复制的行
          view.dispatch({
            changes: {
              from: lineStart,
              insert: lineText + '\n'
            },
            selection: {
              anchor: lineStart + lineText.length,
              head: lineStart + lineText.length
            }
          });
          
          return true;
        }
      },
      {
        key: 'Cmd-ArrowDown',
        run: (view) => {
          // Mac版本向下复制当前行
          const { state } = view;
          const { selection } = state;
          const line = state.doc.lineAt(selection.main.head);
          const lineText = line.text;
          const lineEnd = line.to;
          
          view.dispatch({
            changes: {
              from: lineEnd,
              insert: '\n' + lineText
            },
            selection: {
              anchor: lineEnd + 1 + lineText.length,
              head: lineEnd + 1 + lineText.length
            }
          });
          
          return true;
        }
      },
      {
        key: 'Ctrl-y',
        run: (view) => {
          // 删除当前行
          const { state } = view;
          const { selection } = state;
          const line = state.doc.lineAt(selection.main.head);
          const lineStart = line.from;
          const lineEnd = line.to;
          
          // 如果不是最后一行，包含换行符
          const isLastLine = lineEnd === state.doc.length;
          const deleteFrom = isLastLine && lineStart > 0 ? lineStart - 1 : lineStart;
          const deleteTo = isLastLine ? lineEnd : lineEnd + 1;
          
          // 计算删除后光标位置
          const newPos = Math.min(deleteFrom, state.doc.length - (deleteTo - deleteFrom));
          
          view.dispatch({
            changes: {
              from: deleteFrom,
              to: deleteTo
            },
            selection: {
              anchor: newPos,
              head: newPos
            }
          });
          
          return true;
        }
      },
      {
        key: 'Cmd-y',
        run: (view) => {
          // Mac版本的删除当前行
          const { state } = view;
          const { selection } = state;
          const line = state.doc.lineAt(selection.main.head);
          const lineStart = line.from;
          const lineEnd = line.to;
          
          const isLastLine = lineEnd === state.doc.length;
          const deleteFrom = isLastLine && lineStart > 0 ? lineStart - 1 : lineStart;
          const deleteTo = isLastLine ? lineEnd : lineEnd + 1;
          
          const newPos = Math.min(deleteFrom, state.doc.length - (deleteTo - deleteFrom));
          
          view.dispatch({
            changes: {
              from: deleteFrom,
              to: deleteTo
            },
            selection: {
              anchor: newPos,
              head: newPos
            }
          });
          
          return true;
        }
      }
    ]),
    placeholderExt(`Enter ${getLanguageDisplayName(currentLanguage).toLowerCase()} here...`)
  ];

  // 添加一个用于动态调整编辑器高度的useEffect（仅在非便签模式下）
  useEffect(() => {
    // 浮动便签模式下不需要强制高度调整，让其自然适应flex布局
    if (isSticky) return;

    const adjustEditorHeight = () => {
      const view = getEditorView();
      if (view) {
        const container = view.dom.closest('.editor-container');
        if (container) {
          const containerHeight = container.clientHeight;
          const searchPanelHeight = showSearch ? (showReplace ? (isPopup ? 84 : 96) : (isPopup ? 42 : 48)) : 0;
          const availableHeight = containerHeight - searchPanelHeight;
          
          // 强制设置编辑器高度
          view.dom.style.height = `${availableHeight}px`;
          view.dom.style.maxHeight = `${availableHeight}px`;
          
          // 也设置滚动容器的高度
          const scroller = view.dom.querySelector('.cm-scroller') as HTMLElement;
          if (scroller) {
            scroller.style.height = `${availableHeight}px`;
            scroller.style.maxHeight = `${availableHeight}px`;
          }
        }
      }
    };

    // 初始调整
    setTimeout(adjustEditorHeight, 100);
    
    // 普通编辑器模式：监听窗口大小变化
    window.addEventListener('resize', adjustEditorHeight);
    
    return () => {
      window.removeEventListener('resize', adjustEditorHeight);
    };
  }, [showSearch, showReplace, getEditorView, isSticky]);

  return (
    <div 
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        background: theme === 'dark' ? '#282c34' : '#ffffff', // 强制使用oneDark背景色
        position: 'relative'
      }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {/* 浮动工具栏 */}
      {!showSearch && (
        <div
          style={{
            position: 'relative', // 改为相对定位，让它始终吸顶
            top: 0,
            right: 0,
            zIndex: 1000,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            background: currentTheme.buttonBg,
            borderBottom: `1px solid ${currentTheme.buttonBorder}`,
            borderRadius: '0', // 去掉圆角
            padding: isPopup ? '2px 6px' : '3px 8px', // 进一步减小padding，popup模式更紧凑
            boxShadow: theme === 'dark' 
              ? '0 4px 12px rgba(0, 0, 0, 0.3)'
              : '0 4px 12px rgba(0, 0, 0, 0.1)',
            backdropFilter: 'blur(8px)',
            WebkitBackdropFilter: 'blur(8px)',
            fontSize: isPopup ? '11px' : '12px', // popup模式使用更小字体
            minWidth: isPopup ? '280px' : '300px' // popup模式稍微收窄
          }}
        >
          {/* 左侧：语言选择器 */}
          <div style={{ position: 'relative' }} className="language-selector-container">
            <button
              style={{
                background: 'transparent',
                border: 'none',
                color: manualLanguageOverride ? currentTheme.primaryButton : currentTheme.text,
                padding: isPopup ? '2px 6px' : '4px 8px', // popup模式使用更小的padding
                fontSize: isPopup ? '10px' : '11px', // popup模式使用更小字体
                cursor: 'pointer',
                minWidth: isPopup ? '70px' : '80px' // popup模式更紧凑
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = currentTheme.buttonBorder;
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = 'transparent';
              }}
              onClick={() => setShowLanguageSelector(!showLanguageSelector)}
              title={manualLanguageOverride 
                ? `Manual: ${getLanguageDisplayName(currentLanguage)} (Click to change or reset to auto)`
                : `Auto: ${getLanguageDisplayName(currentLanguage)} (Click to set manually)`
              }
            >
              {manualLanguageOverride ? '🔒' : '🔄'} {getLanguageDisplayName(currentLanguage)}
            </button>
            
            {showLanguageSelector && (
              <div style={{
                position: 'absolute',
                top: '100%',
                left: 0,
                zIndex: 1001,
                background: currentTheme.background,
                border: `1px solid ${currentTheme.buttonBorder}`,
                borderRadius: '4px',
                boxShadow: theme === 'dark' 
                  ? '0 4px 12px rgba(0, 0, 0, 0.3)'
                  : '0 4px 12px rgba(0, 0, 0, 0.1)',
                minWidth: '120px',
                marginTop: '4px'
              }}>
                {/* 自动检测选项 */}
                {manualLanguageOverride && (
                  <>
                    <button
                      style={{
                        display: 'block',
                        width: '100%',
                        padding: '8px 12px',
                        background: 'transparent',
                        border: 'none',
                        color: currentTheme.primaryButton,
                        cursor: 'pointer',
                        fontSize: '11px',
                        textAlign: 'left',
                        borderBottom: `1px solid ${currentTheme.buttonBorder}`,
                        fontWeight: 'bold'
                      }}
                      onClick={resetToAutoDetect}
                    >
                      🔄 Auto Detect
                    </button>
                  </>
                )}
                
                {/* 语言选项 */}
                {getSupportedLanguages().map(({ value, label }) => (
                  <button
                    key={value}
                    style={{
                      display: 'block',
                      width: '100%',
                      padding: '8px 12px',
                      background: value === currentLanguage ? currentTheme.buttonBorder : 'transparent',
                      border: 'none',
                      color: currentTheme.text,
                      cursor: 'pointer',
                      fontSize: '11px',
                      textAlign: 'left'
                    }}
                    onClick={() => handleLanguageChange(value)}
                  >
                    {value === currentLanguage && manualLanguageOverride ? '🔒 ' : ''}{label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* 右侧：功能按钮组 */}
          <div style={{ 
            display: 'flex', 
            alignItems: 'center', 
            gap: isPopup ? '2px' : '4px' // popup模式减小间距
          }}>
            {/* 格式化按钮 */}
            <button
              style={{
                background: 'transparent',
                border: 'none',
                color: currentTheme.text,
                padding: isPopup ? '2px 4px' : '4px 8px', // popup模式使用更小padding
                fontSize: isPopup ? '10px' : '11px', // popup模式使用更小字体
                cursor: 'pointer'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = currentTheme.buttonBorder;
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = 'transparent';
              }}
              onClick={handleFormat}
              title={`Format ${getLanguageDisplayName(currentLanguage)} (Ctrl+J)`}
            >
              Format
            </button>

            {/* 分隔符 */}
            <span style={{ color: currentTheme.textSecondary, fontSize: '12px' }}>|</span>

            {/* 压缩按钮 */}
            <button
              style={{
                background: 'transparent',
                border: 'none',
                color: currentTheme.text,
                padding: isPopup ? '2px 4px' : '4px 8px', // popup模式使用更小padding
                fontSize: isPopup ? '10px' : '11px', // popup模式使用更小字体
                cursor: 'pointer'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = currentTheme.buttonBorder;
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = 'transparent';
              }}
              onClick={handleCompress}
              title="Compress (Ctrl+K)"
            >
              Compress
            </button>

            {/* 分隔符 */}
            <span style={{ color: currentTheme.textSecondary, fontSize: '12px' }}>|</span>

            {/* 复制按钮 */}
            <button
              style={{
                background: 'transparent',
                border: 'none',
                color: copySuccess ? currentTheme.successButton : currentTheme.text,
                padding: isPopup ? '2px 4px' : '4px 8px', // popup模式使用更小padding
                fontSize: isPopup ? '10px' : '11px', // popup模式使用更小字体
                cursor: 'pointer'
              }}
              onMouseEnter={(e) => {
                if (!copySuccess) {
                  e.currentTarget.style.background = currentTheme.buttonBorder;
                }
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = 'transparent';
              }}
              onClick={handleCopy}
              title="Copy to clipboard"
            >
              {copySuccess ? '✓' : 'Copy'}
            </button>

            {/* 分隔符 */}
            <span style={{ color: currentTheme.textSecondary, fontSize: '12px' }}>|</span>

            {/* 清空按钮 */}
            <button
              style={{
                background: 'transparent',
                border: 'none',
                color: currentTheme.text,
                padding: isPopup ? '2px 4px' : '4px 8px', // popup模式使用更小padding
                fontSize: isPopup ? '10px' : '11px', // popup模式使用更小字体
                cursor: 'pointer'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = currentTheme.buttonBorder;
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = 'transparent';
              }}
              onClick={handleClear}
              title="Clear content"
            >
              Clear
            </button>

            {/* 分隔符 */}
            <span style={{ color: currentTheme.textSecondary, fontSize: '12px' }}>|</span>

            {/* 自动换行按钮 - 移到最后 */}
            <button
              style={{
                background: 'transparent',
                border: 'none',
                color: wrap ? currentTheme.primaryButton : currentTheme.text,
                padding: isPopup ? '2px 4px' : '4px 8px', // popup模式使用更小padding
                fontSize: isPopup ? '10px' : '11px', // popup模式使用更小字体
                cursor: 'pointer'
              }}
              onMouseEnter={(e) => {
                if (!wrap) {
                  e.currentTarget.style.background = currentTheme.buttonBorder;
                }
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = 'transparent';
              }}
              onClick={() => setWrap(!wrap)}
              title="Toggle word wrap"
            >
              Wrap
            </button>
          </div>
        </div>
      )}

      {/* 搜索面板 */}
      {showSearch && (
        <div style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          background: currentTheme.background,
          borderBottom: `1px solid ${currentTheme.buttonBorder}`,
          padding: isPopup ? '4px 12px' : '8px 16px',
          minHeight: isPopup ? '36px' : '40px',
          boxSizing: 'border-box',
          zIndex: 1000,
          display: 'flex',
          flexDirection: 'column',
          gap: isPopup ? '6px' : '8px',
          boxShadow: theme === 'dark' 
            ? '0 4px 12px rgba(0, 0, 0, 0.3)'
            : '0 4px 12px rgba(0, 0, 0, 0.1)'
        }}>
          {/* 第一行：查找 */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              flex: 1,
              background: currentTheme.buttonBg,
              border: `1px solid ${currentTheme.buttonBorder}`,
              borderRadius: '4px',
              padding: '0 8px'
            }}>
              <span style={{ 
                fontSize: '12px',
                color: currentTheme.textSecondary,
                marginRight: '8px',
                minWidth: '24px'
              }}>🔍</span>
              <input
                type="text"
                placeholder="Find"
                value={searchText}
                onChange={(e) => handleSearchTextChange(e.target.value)}
                className={`custom-search-input search-input-${editorId.current}`}
                style={{
                  flex: 1,
                  padding: '2px 0',
                  border: 'none',
                  background: 'transparent',
                  color: currentTheme.text,
                  fontSize: '13px',
                  outline: 'none'
                }}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key === 'r') {
                    e.preventDefault();
                    e.stopPropagation();
                    
                    if (!showReplace) {
                      setShowReplace(true);
                    } else {
                      closeSearch();
                    }
                    return;
                  }
                  
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (e.shiftKey) {
                      handleFindPrev();
                    } else {
                      handleFindNext();
                    }
                  } else if (e.key === 'Escape') {
                    closeSearch();
                  }
                }}
              />
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <button
                  onClick={handleFindNext}
                  style={{
                    width: '24px',
                    height: '24px',
                    border: 'none',
                    background: 'transparent',
                    color: currentTheme.text,
                    cursor: 'pointer',
                    borderRadius: '2px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '12px'
                  }}
                  title="Find next (Enter)"
                >
                  ↓
                </button>
                <button
                  onClick={handleFindPrev}
                  style={{
                    width: '24px',
                    height: '24px',
                    border: 'none',
                    background: 'transparent',
                    color: currentTheme.text,
                    cursor: 'pointer',
                    borderRadius: '2px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '12px'
                  }}
                  title="Find previous (Shift+Enter)"
                >
                  ↑
                </button>
              </div>
            </div>
            
            {/* 搜索选项按钮 */}
            <button
              onClick={() => setSearchCaseSensitive(!searchCaseSensitive)}
              style={{
                padding: '4px 8px',
                background: searchCaseSensitive ? currentTheme.primaryButton : currentTheme.buttonBg,
                border: `1px solid ${searchCaseSensitive ? currentTheme.primaryButton : currentTheme.buttonBorder}`,
                borderRadius: '4px',
                color: searchCaseSensitive ? '#fff' : currentTheme.text,
                cursor: 'pointer',
                fontSize: '11px'
              }}
              title="Match case"
            >
              Aa
            </button>
            
            <button
              onClick={() => setSearchRegex(!searchRegex)}
              style={{
                padding: '4px 8px',
                background: searchRegex ? currentTheme.primaryButton : currentTheme.buttonBg,
                border: `1px solid ${searchRegex ? currentTheme.primaryButton : currentTheme.buttonBorder}`,
                borderRadius: '4px',
                color: searchRegex ? '#fff' : currentTheme.text,
                cursor: 'pointer',
                fontSize: '11px'
              }}
              title="Regular expression"
            >
              .*
            </button>
            
            {/* 匹配计数 */}
            <span style={{
              fontSize: '11px',
              color: currentTheme.textSecondary,
              minWidth: '60px',
              textAlign: 'right'
            }}>
              {getMatchDisplay()}
            </span>
            
            {/* 关闭按钮 */}
            <button
              onClick={closeSearch}
              style={{
                width: '24px',
                height: '24px',
                border: 'none',
                background: 'transparent',
                color: currentTheme.text,
                cursor: 'pointer',
                borderRadius: '2px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '14px'
              }}
              title="Close (Esc)"
            >
              ×
            </button>
          </div>
          
          {/* 第二行：替换 */}
          {showReplace && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <div style={{
                display: 'flex',
                alignItems: 'center',
                flex: 1,
                background: currentTheme.buttonBg,
                border: `1px solid ${currentTheme.buttonBorder}`,
                borderRadius: '4px',
                padding: '0 8px'
              }}>
                <span style={{ 
                  fontSize: '12px',
                  color: currentTheme.textSecondary,
                  marginRight: '8px',
                  minWidth: '24px'
                }}>↪️</span>
                <input
                  type="text"
                  placeholder="Replace"
                  value={replaceText}
                  onChange={(e) => setReplaceText(e.target.value)}
                  style={{
                    flex: 1,
                    padding: '2px 0',
                    border: 'none',
                    background: 'transparent',
                    color: currentTheme.text,
                    fontSize: '13px',
                    outline: 'none'
                  }}
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key === 'r') {
                      e.preventDefault();
                      e.stopPropagation();
                      // 在替换框中按Ctrl+R关闭搜索面板
                      closeSearch();
                      return;
                    }
                    
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleReplace();
                    } else if (e.key === 'Escape') {
                      closeSearch();
                    }
                  }}
                />
              </div>
              
              {/* 替换按钮 */}
              <button
                onClick={handleReplace}
                style={{
                  padding: '4px 12px',
                  background: currentTheme.buttonBg,
                  border: `1px solid ${currentTheme.buttonBorder}`,
                  borderRadius: '4px',
                  color: currentTheme.text,
                  cursor: 'pointer',
                  fontSize: '11px'
                }}
                title="Replace all"
              >
                Replace All
              </button>
            </div>
          )}
        </div>
      )}

      {/* 编辑器主体 */}
      <div 
        className="editor-container"
        style={{ 
        flex: 1, 
        minHeight: 0,
        paddingTop: showSearch ? (showReplace ? (isPopup ? '64px' : '96px') : (isPopup ? '32px' : '48px')) : '0', // 只为搜索面板预留空间
        margin: 0, // 确保没有外边距
        overflow: 'hidden', // 防止外层滚动
          position: 'relative', // 确保相对定位
          height: '100%', // 明确设置高度
          boxSizing: 'border-box' // 确保盒模型正确
      }}>
        <style>
          {`
            /* 搜索高亮样式 */
            .cm-search-highlight {
              background-color: ${theme === 'dark' ? 'rgba(255, 255, 0, 0.3)' : 'rgba(255, 255, 0, 0.5)'} !important;
              border: 1px solid ${theme === 'dark' ? '#ffeb3b' : '#ffc107'};
              border-radius: 2px;
            }
            
            /* 隐藏CodeMirror默认的搜索面板 */
            .cm-panel.cm-search {
              display: none !important;
            }
            .cm-search-query {
              display: none !important;
            }
            
            /* 强制设置选中背景色为蓝色 */
            .editor-container .cm-editor .cm-selectionBackground,
            .editor-container .cm-editor ::selection,
            .editor-container .cm-content ::selection,
            .editor-container .cm-line ::selection {
              background-color: ${theme === 'dark' ? '#264f78' : '#b3d4fc'} !important;
              color: ${theme === 'dark' ? '#ffffff' : '#000000'} !important;
            }
            
            .editor-container .cm-focused .cm-selectionBackground,
            .editor-container .cm-focused ::selection {
              background-color: ${theme === 'dark' ? '#264f78' : '#b3d4fc'} !important;
              color: ${theme === 'dark' ? '#ffffff' : '#000000'} !important;
            }
            
            /* 激进的编辑器高度控制 */
            .editor-container .cm-editor {
              height: 100% !important;
              width: 100% !important;
              position: relative !important;
              display: flex !important;
              flex-direction: column !important;
              overflow: hidden !important;
            }
            
            /* 滚动容器必须占满剩余空间 */
            .editor-container .cm-scroller {
              flex: 1 !important;
              height: auto !important;
              min-height: 0 !important;
              overflow: auto !important;
              margin: 0 !important;
              padding: 0 !important;
              box-sizing: border-box !important;
            }
            
            /* 内容区域紧贴容器 */
            .editor-container .cm-content {
              min-height: 100% !important;
              padding: 8px !important;
              margin: 0 !important;
              box-sizing: border-box !important;
              /* 关键：移除所有bottom相关的spacing */
              padding-bottom: 8px !important;
              margin-bottom: 0 !important;
            }
            
            /* 强制移除任何可能的底部空间 */
            .editor-container .cm-editor::after,
            .editor-container .cm-scroller::after,
            .editor-container .cm-content::after {
              display: none !important;
            }
            
            /* 滚动条样式 */
            .editor-container .cm-scroller::-webkit-scrollbar {
              width: 12px !important;
              height: 12px !important;
            }
            
            .editor-container .cm-scroller::-webkit-scrollbar-track {
              background: ${theme === 'dark' ? '#282c34' : '#ffffff'} !important;
              border-radius: 0 !important;
            }
            
            .editor-container .cm-scroller::-webkit-scrollbar-thumb {
              background: ${theme === 'dark' ? '#4f5660' : '#c1c1c1'} !important;
              border-radius: 0 !important;
              border: none !important;
              transition: background 0.2s ease !important;
            }
            
            .editor-container .cm-scroller::-webkit-scrollbar-thumb:hover {
              background: ${theme === 'dark' ? '#5c6370' : '#a8a8a8'} !important;
            }
            
            .editor-container .cm-scroller::-webkit-scrollbar-corner {
              background: ${theme === 'dark' ? '#282c34' : '#ffffff'} !important;
            }
          `}
        </style>
        <CodeMirror
          ref={editorRef}
          value={value}
          onChange={onChange}
          extensions={extensions}
          style={{
            height: '100%',
            width: '100%',
            fontSize: `${fontSize}px`,
            margin: 0,
            padding: 0,
            // 强制设置背景色
            backgroundColor: theme === 'dark' ? '#282c34' : '#ffffff'
          }}
        />
      </div>
    </div>
  );
} 