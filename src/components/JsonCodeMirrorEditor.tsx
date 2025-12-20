import React, { useState, useCallback, useRef } from 'react';
import CodeMirror from '@uiw/react-codemirror';
import { json } from '@codemirror/lang-json';
import { oneDark } from '@codemirror/theme-one-dark';
import { EditorView, keymap, Decoration, DecorationSet } from '@codemirror/view';
import { placeholder as placeholderExt } from '@codemirror/view';
import { search, highlightSelectionMatches, searchKeymap } from '@codemirror/search';
import { defaultKeymap } from '@codemirror/commands';
import { Extension, StateField, StateEffect } from '@codemirror/state';

// 在组件外部定义StateEffect，确保它们是稳定的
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
  value: any;
  onChange: any;
  isPopup?: boolean;
  isSticky?: boolean; // 新增：便签模式标识
  theme?: 'dark' | 'light';
  fontSize?: number;
  showAlert?: (options: {
    type?: 'info' | 'warning' | 'error' | 'success';
    message: string;
    onConfirm?: () => void;
    confirmText?: string;
  }) => void;
}

export default function JsonCodeMirrorEditor({ 
  value, 
  onChange, 
  isPopup = false, 
  isSticky = false, 
  theme = 'dark',
  fontSize = 13,
  showAlert 
}: Props) {
  const [wrap, setWrap] = useState(true);
  const [isHovered, setIsHovered] = useState(false); // 跟踪编辑器悬停状态
  const [copySuccess, setCopySuccess] = useState(false); // 复制成功状态
  const [showSearch, setShowSearch] = useState(false); // 显示/隐藏搜索面板
  const [showReplace, setShowReplace] = useState(false); // 显示/隐藏替换功能
  const [searchText, setSearchText] = useState(''); // 搜索文本
  const [replaceText, setReplaceText] = useState(''); // 替换文本
  const [searchCaseSensitive, setSearchCaseSensitive] = useState(false); // 大小写敏感
  const [searchRegex, setSearchRegex] = useState(false); // 正则表达式
  const [currentMatch, setCurrentMatch] = useState(0); // 当前匹配项索引
  const [totalMatches, setTotalMatches] = useState(0); // 总匹配数
  const editorRef = useRef<any>(null); // CodeMirror组件引用
  const editorId = useRef(`editor-${Math.random().toString(36).substr(2, 9)}`); // 唯一编辑器ID

  // 获取编辑器视图实例
  const getEditorView = useCallback((): EditorView | null => {
    if (editorRef.current && editorRef.current.view) {
      return editorRef.current.view;
    }
    return null;
  }, []);

  // 在搜索面板中显示匹配计数
  const getMatchDisplay = () => {
    if (!showSearch || !searchText.trim()) return '';
    if (totalMatches === 0) return 'No matches';
    return `${currentMatch}/${totalMatches}`;
  };

  // 主题样式定义
  const themeStyles = {
    dark: {
      background: '#2b2b2b',
      text: '#a9b7c6',
      textSecondary: '#808080',
      buttonBg: 'rgba(60, 63, 65, 0.9)',
      buttonBorder: '#515658',
      primaryButton: '#4a90e2',
      successButton: '#629755',
      scrollbarBg: '#2b2b2b',
      scrollbarThumb: '#515658',
      scrollbarThumbHover: '#626466',
      lineNumberBg: '#313335',
      lineNumber: '#606366',
      activeLine: '#323232',
      selection: 'rgb(74, 144, 226)' // 统一使用蓝色
    },
    light: {
      background: '#ffffff',
      text: '#24292e',
      textSecondary: '#6a737d',
      buttonBg: 'rgba(248, 249, 250, 0.95)',
      buttonBorder: '#e1e4e8',
      primaryButton: '#0366d6',
      successButton: '#28a745',
      scrollbarBg: '#ffffff',
      scrollbarThumb: '#e1e4e8',
      scrollbarThumbHover: '#c6cbd1',
      lineNumberBg: '#ffffff',
      lineNumber: '#959da5',
      activeLine: '#f6f8fa',
      selection: '#b3d4fc' // 浅蓝色
    }
  };

  const currentTheme = themeStyles[theme];

  // 格式化 JSON - 优化版本，修复首次点击无反应问题
  const handleFormat = useCallback(() => {
    // 确保onChange函数存在
    if (!onChange || typeof onChange !== 'function') {
      if (showAlert) {
        showAlert({
          type: 'error',
          message: 'Editor initialization exception, please refresh the page to try again',
          onConfirm: () => {}
        });
      }
      return;
    }

    if (!value || !value.trim()) {
      // 如果内容为空，不做任何操作
      return;
    }

    try {
      // 尝试解析并格式化JSON
      const trimmedValue = value.trim();
      
      // 预处理：修复一些常见的JSON格式问题
      let processedValue = trimmedValue;
      
      // 如果没有大括号，尝试添加
      if (!processedValue.startsWith('{') && !processedValue.startsWith('[')) {
        processedValue = '{' + processedValue + '}';
      }
      
      // 修复单引号为双引号
      processedValue = processedValue.replace(/'/g, '"');
      
      // 修复属性名没有引号的情况
      processedValue = processedValue.replace(/([{,]\s*)([a-zA-Z_$][a-zA-Z0-9_$]*)\s*:/g, '$1"$2":');
      
      const parsed = JSON.parse(processedValue);
      const formatted = JSON.stringify(parsed, null, 2);
      
      // 立即调用onChange
      onChange(formatted);
      
      // 成功提示
      if (navigator.clipboard) {
        // 静默复制到剪贴板
        navigator.clipboard.writeText(formatted).catch(() => {
          // 静默处理复制失败
        });
      }
      
    } catch (error) {
      // 详细的错误处理
      try {
        // 移除多余的逗号和分号
        let fixedValue = value.trim()
          .replace(/,\s*}/g, '}')  // 移除对象末尾的逗号
          .replace(/,\s*]/g, ']')  // 移除数组末尾的逗号
          .replace(/;/g, ',');     // 替换分号为逗号
        
        const parsed = JSON.parse(fixedValue);
        const formatted = JSON.stringify(parsed, null, 2);
        
        onChange(formatted);
        
      } catch (secondError) {
        // 如果还是失败，显示具体的错误信息
        const errorMsg = error.message || 'Unknown error';
        if (showAlert) {
          showAlert({
            type: 'error',
            message: `JSON formatting failed: ${errorMsg}\n\nPlease check if the JSON syntax is correct.\n\nTips:\n1. Property names need to be enclosed in double quotes\n2. String values need to be enclosed in double quotes\n3. Object and array structures must be complete`,
            confirmText: 'OK'
          });
        }
      }
    }
  }, [value, onChange, showAlert]);

  // 压缩 JSON - 将JSON压缩为最紧凑的格式
  const handleCompress = useCallback(() => {
    // 确保onChange函数存在
    if (!onChange || typeof onChange !== 'function') {
      if (showAlert) {
        showAlert({
          type: 'error',
          message: 'Editor initialization exception, please refresh the page to try again',
          onConfirm: () => {}
        });
      }
      return;
    }

    if (!value || !value.trim()) {
      // 如果内容为空，不做任何操作
      return;
    }

    try {
      // 尝试解析并压缩JSON
      const trimmedValue = value.trim();
      
      // 预处理：修复一些常见的JSON格式问题（和格式化函数相同的逻辑）
      let processedValue = trimmedValue;
      
      // 如果没有大括号，尝试添加
      if (!processedValue.startsWith('{') && !processedValue.startsWith('[')) {
        processedValue = '{' + processedValue + '}';
      }
      
      // 修复单引号为双引号
      processedValue = processedValue.replace(/'/g, '"');
      
      // 修复属性名没有引号的情况
      processedValue = processedValue.replace(/([{,]\s*)([a-zA-Z_$][a-zA-Z0-9_$]*)\s*:/g, '$1"$2":');
      
      const parsed = JSON.parse(processedValue);
      const compressed = JSON.stringify(parsed); // 不传入缩进参数，得到紧凑格式
      
      // 立即调用onChange
      onChange(compressed);
      
      // 成功提示
      if (navigator.clipboard) {
        // 静默复制到剪贴板
        navigator.clipboard.writeText(compressed).catch(() => {
          // 静默处理复制失败
        });
      }
      
    } catch (error) {
      // 详细的错误处理（和格式化函数相同的逻辑）
      try {
        // 移除多余的逗号和分号
        let fixedValue = value.trim()
          .replace(/,\s*}/g, '}')  // 移除对象末尾的逗号
          .replace(/,\s*]/g, ']')  // 移除数组末尾的逗号
          .replace(/;/g, ',');     // 替换分号为逗号
        
        const parsed = JSON.parse(fixedValue);
        const compressed = JSON.stringify(parsed);
        
        onChange(compressed);
        
      } catch (secondError) {
        // 如果还是失败，显示具体的错误信息
        const errorMsg = error.message || 'Unknown error';
        if (showAlert) {
          showAlert({
            type: 'error',
            message: `JSON compression failed: ${errorMsg}\n\nPlease check if the JSON syntax is correct.\n\nTips:\n1. Property names need to be enclosed in double quotes\n2. String values need to be enclosed in double quotes\n3. Object and array structures must be complete`,
            confirmText: 'OK'
          });
        }
      }
    }
  }, [value, onChange, showAlert]);

  // 复制内容 - 优化版本
  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(value);
      
      // 显示成功图标
      setCopySuccess(true);
      setTimeout(() => {
        setCopySuccess(false);
      }, 1500); // 1.5秒后恢复
      
    } catch (error) {
      // 回退方案
      try {
        const textArea = document.createElement('textarea');
        textArea.value = value;
        document.body.appendChild(textArea);
        textArea.select();
        document.execCommand('copy');
        document.body.removeChild(textArea);
        
        setCopySuccess(true);
        setTimeout(() => {
          setCopySuccess(false);
        }, 1500);
        
      } catch (fallbackError) {
        if (showAlert) {
          showAlert({
            type: 'error',
            message: 'Copy failed, please manually select and copy text',
            confirmText: 'OK'
          });
        }
      }
    }
  }, [value, showAlert]);

  // 清空内容
  const handleClear = useCallback(() => {
    onChange('');
  }, [onChange]);

  // 搜索辅助函数
  const performSearch = useCallback((searchTerm: string, caseSensitive: boolean, isRegex: boolean, direction: 'next' | 'prev' = 'next') => {
    const view = getEditorView();
    if (!view || !searchTerm.trim()) {
      // 清空搜索时清除高亮
      if (view) {
        view.dispatch({
          effects: clearHighlights.of(null)
        });
      }
      setCurrentMatch(0);
      setTotalMatches(0);
      return;
    }

    const { state } = view;
    
    try {
      // 构建搜索选项
      const flags = caseSensitive ? 'g' : 'gi';
      let regex: RegExp;
      
      if (isRegex) {
        regex = new RegExp(searchTerm, flags);
      } else {
        // 转义特殊字符
        const escaped = searchTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        regex = new RegExp(escaped, flags);
      }

      // 查找所有匹配项
      const text = state.doc.toString();
      const matches: { from: number; to: number }[] = [];
      let match;
      
      while ((match = regex.exec(text)) !== null) {
        matches.push({
          from: match.index,
          to: match.index + match[0].length
        });
        
        // 防止无限循环（当匹配空字符串时）
        if (match[0].length === 0) {
          regex.lastIndex++;
        }
      }

      setTotalMatches(matches.length);
      
      if (matches.length === 0) {
        setCurrentMatch(0);
        // 清除高亮
        view.dispatch({
          effects: clearHighlights.of(null)
        });
        return;
      }

      // 添加高亮装饰
      view.dispatch({
        effects: addHighlights.of(matches)
      });

      // 确定当前选择位置
      const currentPos = state.selection.main.head;
      let targetIndex = 0;

      if (direction === 'next') {
        // 找到第一个在当前位置之后的匹配项
        targetIndex = matches.findIndex(m => m.from > currentPos);
        if (targetIndex === -1) {
          // 如果没有找到，回到第一个
          targetIndex = 0;
        }
      } else {
        // 找到最后一个在当前位置之前的匹配项
        for (let i = matches.length - 1; i >= 0; i--) {
          if (matches[i].from < currentPos) {
            targetIndex = i;
            break;
          }
        }
        // 如果没有找到，回到最后一个
        if (targetIndex === 0 && matches[0].from >= currentPos) {
          targetIndex = matches.length - 1;
        }
      }

      setCurrentMatch(targetIndex + 1);

      // 选中并滚动到目标匹配项
      const targetMatch = matches[targetIndex];
      view.dispatch({
        selection: { anchor: targetMatch.from, head: targetMatch.to },
        effects: EditorView.scrollIntoView(targetMatch.from, { y: 'center' })
      });

    } catch (error) {
      if (showAlert) {
        showAlert({
          type: 'error',
          message: 'Search expression is incorrect',
          confirmText: 'OK'
        });
      }
    }
  }, [showAlert, getEditorView]);

  // 获取编辑器实例的回调
  const handleEditorMount = useCallback((view: EditorView) => {
    editorRef.current = view;
  }, []);

  // 查找和替换功能
  const handleSearch = useCallback(() => {
    const wasOpen = showSearch;
    setShowSearch(!showSearch);
    
    if (!wasOpen) {
      // 打开搜索面板时，检查是否有选中的文本
      const view = getEditorView();
      if (view) {
        const selection = view.state.selection.main;
        if (!selection.empty) {
          // 有选中文本，填入搜索框
          const selectedText = view.state.doc.sliceString(selection.from, selection.to);
          setSearchText(selectedText);
          
          // 延迟搜索选中的文本
          setTimeout(() => {
            performSearch(selectedText, searchCaseSensitive, searchRegex, 'next');
          }, 100);
        }
      }
      
      // 自动聚焦到搜索输入框
      setTimeout(() => {
        const searchInput = document.querySelector(`.custom-search-input.search-input-${editorId.current}`) as HTMLInputElement;
        if (searchInput) {
          searchInput.focus();
          if (searchText) {
            searchInput.select();
          }
        }
      }, 100);
    } else {
      // 关闭时清除高亮
      const view = getEditorView();
      if (view) {
        view.dispatch({
          effects: clearHighlights.of(null)
        });
      }
      setCurrentMatch(0);
      setTotalMatches(0);
    }
  }, [showSearch, getEditorView, searchCaseSensitive, searchRegex, performSearch, searchText]);

  // 查找替换功能
  const handleSearchReplace = useCallback(() => {
    const wasOpen = showSearch;
    setShowSearch(true);
    setShowReplace(true);
    
    if (!wasOpen) {
      // 自动聚焦到搜索输入框
      setTimeout(() => {
        const searchInput = document.querySelector(`.custom-search-input.search-input-${editorId.current}`) as HTMLInputElement;
        if (searchInput) {
          searchInput.focus();
          searchInput.select();
        }
      }, 100);
    }
  }, [showSearch]);

  // 关闭搜索面板
  const closeSearch = useCallback(() => {
    setShowSearch(false);
    setShowReplace(false);
    
    // 清除高亮
    const view = getEditorView();
    if (view) {
      view.dispatch({
        effects: clearHighlights.of(null)
      });
    }
    setCurrentMatch(0);
    setTotalMatches(0);
  }, [getEditorView]);

  // 处理全局快捷键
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
      // 浮动便签模式下，只要不是在其他输入框中，就允许快捷键
      const isInOtherInput = activeElement && (
        activeElement.tagName === 'INPUT' ||
        activeElement.tagName === 'TEXTAREA' ||
        (activeElement instanceof HTMLElement && activeElement.contentEditable === 'true')
      ) && !isInSearchInput && !activeElement.closest('.cm-editor');
      
      if (isInOtherInput && !isEscapeShortcut) {
        return; // 在其他输入控件中，不处理快捷键
      }
      // 浮动便签模式下，其他情况都允许快捷键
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
      if (!showSearch) {
        // 显示搜索面板
        setShowSearch(true);
        setShowReplace(false);
        handleSearch();
      } else if (showReplace) {
        // 当前显示搜索+替换，切换到纯搜索
        setShowReplace(false);
      } else {
        // 当前显示纯搜索，关闭搜索
        closeSearch();
      }
    } else if (isReplaceShortcut) {
      if (!showSearch) {
        // 显示搜索+替换面板
        setShowSearch(true);
        setShowReplace(true);
        handleSearchReplace();
      } else if (!showReplace) {
        // 显示纯搜索，切换到搜索+替换
        setShowReplace(true);
      } else {
        // 当前显示搜索+替换，关闭搜索
        closeSearch();
      }
    } else if (isEscapeShortcut) {
      closeSearch();
    }
  }, [handleSearch, handleSearchReplace, closeSearch, showSearch, showReplace, getEditorView, isSticky]);

  // 添加全局键盘事件监听
  React.useEffect(() => {
    // 使用捕获阶段监听，确保能更早地拦截快捷键
    document.addEventListener('keydown', handleGlobalKeyDown, true);
    return () => {
      document.removeEventListener('keydown', handleGlobalKeyDown, true);
    };
  }, [handleGlobalKeyDown]);

  const handleFindNext = useCallback(() => {
    performSearch(searchText, searchCaseSensitive, searchRegex, 'next');
  }, [searchText, searchCaseSensitive, searchRegex, performSearch]);

  const handleFindPrev = useCallback(() => {
    performSearch(searchText, searchCaseSensitive, searchRegex, 'prev');
  }, [searchText, searchCaseSensitive, searchRegex, performSearch]);

  // 当搜索文本变化时自动搜索
  const handleSearchTextChange = useCallback((newText: string) => {
    setSearchText(newText);
    // 不在这里触发搜索，让useEffect统一处理
  }, []);

  // 当搜索选项变化时重新搜索 - 统一的搜索触发点
  React.useEffect(() => {
    if (searchText.trim()) {
      // 延迟搜索，避免过于频繁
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

  const handleReplace = useCallback(() => {
    if (!searchText.trim()) return;
    
    // 简单的替换实现
    const flags = searchCaseSensitive ? 'g' : 'gi';
    let regex: RegExp;
    
    try {
      if (searchRegex) {
        regex = new RegExp(searchText, flags);
      } else {
        // 转义特殊字符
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

  const handleReplaceAll = useCallback(() => {
    // 使用相同的逻辑，因为我们已经用了全局标志
    handleReplace();
  }, [handleReplace]);

  // CodeMirror 快捷键扩展：Ctrl+J/Cmd+J 格式化
  const formatKeymap = keymap.of([
    {
      key: 'Mod-j', // Ctrl+J/Cmd+J
      preventDefault: true,
      run: () => {
        handleFormat();
        return true;
      },
    },
  ]);

  // IDEA 样式参数
  const btnFontSize = isPopup ? (isSticky ? 10 : 11) : 12; // 浮动便签进一步减小
  const btnPadding = isPopup ? (isSticky ? '3px 6px' : '4px 8px') : '6px 12px'; // 浮动便签进一步减小
  const btnRadius = 4;
  const btnGap = isPopup ? (isSticky ? 4 : 6) : 8; // 浮动便签进一步减小间距
  
  // placeholder 插件
  const placeholderExtension = placeholderExt(
    isPopup 
      ? 'JSON Editor (Ctrl+J Format)' 
      : 'IDEA Style JSON Editor (Ctrl+J Format)'
  );

  // IDEA 样式按钮 - 调整为和GitHub按钮一样的大小
  const getButtonStyle = (variant: 'primary' | 'secondary' | 'success' | 'danger') => {
    const baseStyle = {
      width: 20, // 和GitHub按钮一样的宽度
      height: 20, // 和GitHub按钮一样的高度
      fontSize: 12, // 稍小的字体大小适配20px按钮
      padding: 0, // 固定大小时不需要padding
      borderRadius: 4, // 和GitHub按钮一样的圆角
      border: `1px solid ${currentTheme.buttonBorder}`,
      cursor: 'pointer',
      fontWeight: 400,
      transition: 'all 0.2s ease',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center', // 内容居中
      lineHeight: '1',
      fontFamily: 'inherit',
      backdropFilter: 'blur(8px)',
      boxShadow: '0 2px 8px rgba(0, 0, 0, 0.3)'
    };

    switch (variant) {
      case 'primary':
        return {
          ...baseStyle,
          background: `${currentTheme.primaryButton}dd`,
          color: '#fff',
          border: `1px solid ${currentTheme.primaryButton}`
        };
      case 'success':
        return {
          ...baseStyle,
          background: `${currentTheme.successButton}dd`,
          color: '#fff',
          border: `1px solid ${currentTheme.successButton}`
        };
      case 'danger':
        return {
          ...baseStyle,
          background: theme === 'dark' ? 'rgba(255, 68, 68, 0.9)' : 'rgba(211, 58, 73, 0.9)',
          color: '#fff',
          border: theme === 'dark' ? '1px solid #ff4444' : '1px solid #d73a49'
        };
      case 'secondary':
      default:
        return {
          ...baseStyle,
          background: currentTheme.buttonBg,
          color: currentTheme.text,
          border: `1px solid ${currentTheme.buttonBorder}`
        };
    }
  };

  const handleButtonHover = (e: React.MouseEvent<HTMLButtonElement>, variant: 'primary' | 'secondary' | 'success' | 'danger', isHover: boolean) => {
    const button = e.currentTarget;
    
    if (isHover) {
      switch (variant) {
        case 'primary':
          button.style.background = theme === 'dark' ? 'rgba(91, 160, 242, 0.95)' : 'rgba(3, 102, 214, 0.95)';
          button.style.color = '#ffffff';
          break;
        case 'success':
          button.style.background = theme === 'dark' ? 'rgba(115, 168, 102, 0.95)' : 'rgba(40, 167, 69, 0.95)';
          button.style.color = '#ffffff';
          break;
        case 'danger':
          button.style.background = theme === 'dark' ? 'rgba(255, 85, 85, 0.95)' : 'rgba(211, 58, 73, 0.95)';
          button.style.color = '#ffffff';
          break;
        case 'secondary':
          button.style.background = theme === 'dark' ? 'rgba(81, 86, 88, 0.95)' : 'rgba(108, 117, 125, 0.95)';
          button.style.color = '#ffffff';
          break;
      }
    } else {
      switch (variant) {
        case 'primary':
          button.style.background = `${currentTheme.primaryButton}dd`;
          button.style.color = '#fff';
          break;
        case 'success':
          button.style.background = `${currentTheme.successButton}dd`;
          button.style.color = '#fff';
          break;
        case 'danger':
          button.style.background = theme === 'dark' ? 'rgba(255, 68, 68, 0.9)' : 'rgba(211, 58, 73, 0.9)';
          button.style.color = '#fff';
          break;
        case 'secondary':
          button.style.background = currentTheme.buttonBg;
          button.style.color = currentTheme.text;
          break;
      }
    }
  };

  return (
    <div 
      style={{ 
        flex: 1, 
        display: 'flex', 
        flexDirection: 'column', 
        background: currentTheme.background,
        height: '100%',
        minHeight: 0,
        overflow: 'hidden', // 防止外部滚动条
        position: 'relative',
        transition: 'background-color 0.3s ease'
      }}
      onMouseOver={() => setIsHovered(true)}
      onMouseOut={() => setIsHovered(false)}
    >
      {/* 为popup模式添加强制的全局CSS样式 */}
      <style>
        {`
          /* 针对所有模式的强制选中样式 */
          .cm-editor .cm-selectionBackground,
          .cm-focused .cm-selectionBackground,
          .cm-editor.cm-focused .cm-selectionBackground,
          .cm-selectionLayer .cm-selectionBackground,
          div.cm-selectionBackground {
            background-color: ${theme === 'dark' ? 'rgb(74, 144, 226)' : '#b3d4fc'} !important;
            color: ${theme === 'dark' ? '#ffffff' : '#000000'} !important;
          }
          
          /* 浏览器原生选中样式强制覆盖 */
          .cm-editor ::selection,
          .cm-content ::selection,
          .cm-line ::selection,
          .cm-editor *::selection {
            background-color: ${theme === 'dark' ? 'rgb(74, 144, 226)' : '#b3d4fc'} !important;
            color: ${theme === 'dark' ? '#ffffff' : '#000000'} !important;
          }
          
          /* 额外的强制样式确保在所有环境下都生效 */
          .cm-editor .cm-selectionBackground * {
            color: ${theme === 'dark' ? '#ffffff' : '#000000'} !important;
          }
          .cm-editor .cm-content ::selection {
            background-color: ${theme === 'dark' ? 'rgb(74, 144, 226)' : '#b3d4fc'} !important;
            color: ${theme === 'dark' ? '#ffffff' : '#000000'} !important;
          }
          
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
        `}
      </style>
      {/* 简化的样式 */}
      {/* 不需要额外的样式了，EditorView.theme已经处理了选中背景色 */}
      
      {/* 悬浮操作按钮 - 调整位置更贴近编辑区顶部 */}
      {isHovered && !showSearch && ( // 搜索时隐藏悬浮按钮，避免遮挡
        <div style={{
          position: 'absolute',
          top: isPopup ? 6 : 8, // 上移，更贴近编辑区顶部
          right: isPopup ? 12 : 16,
          display: 'flex',
          alignItems: 'center',
          gap: btnGap,
          zIndex: 100,
          opacity: 0.9,
          transition: 'opacity 0.2s ease'
        }}>
          <button
            onClick={handleFormat}
            style={getButtonStyle('primary')}
            onMouseOver={e => handleButtonHover(e, 'primary', true)}
            onMouseOut={e => handleButtonHover(e, 'primary', false)}
            title="Format JSON (Ctrl+J) - Supports automatic repair of common errors"
          >
            🔧
          </button>
          
          <button
            onClick={handleCompress}
            style={getButtonStyle('secondary')}
            onMouseOver={e => handleButtonHover(e, 'secondary', true)}
            onMouseOut={e => handleButtonHover(e, 'secondary', false)}
            title="Compress JSON - Convert to compact single-line format"
          >
            📦
          </button>
          
          <button
            onClick={handleCopy}
            style={getButtonStyle('success')}
            onMouseOver={e => handleButtonHover(e, 'success', true)}
            onMouseOut={e => handleButtonHover(e, 'success', false)}
            title="Copy content to clipboard"
          >
            {copySuccess ? '✅' : '📋'}
          </button>
          
          <button
            onClick={() => setWrap(!wrap)}
            style={getButtonStyle('secondary')}
            onMouseOver={e => handleButtonHover(e, 'secondary', true)}
            onMouseOut={e => handleButtonHover(e, 'secondary', false)}
            title={wrap ? 'Disable auto-wrap' : 'Enable auto-wrap'}
          >
            {wrap ? '↩️' : '➡️'}
          </button>
          
          {/* 清空按钮 - 只在非popup模式显示 */}
          {!isPopup && (
            <button
              onClick={handleClear}
              style={getButtonStyle('danger')}
              onMouseOver={e => handleButtonHover(e, 'danger', true)}
              onMouseOut={e => handleButtonHover(e, 'danger', false)}
              title="Clear editor content"
            >
              🗑️
            </button>
          )}
        </div>
      )}
      
      {/* 移除水平工具栏 */}
      {false && (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'flex-end',
          padding: isPopup ? '6px 12px' : '8px 16px',
          background: theme === 'dark' 
            ? 'linear-gradient(135deg, #3c3f41 0%, #444749 100%)'
            : 'linear-gradient(135deg, #f6f8fa 0%, #e9ecef 100%)',
          borderBottom: `1px solid ${currentTheme.buttonBorder}`,
          gap: isPopup ? 6 : 8,
          minHeight: isPopup ? '36px' : '40px',
          boxSizing: 'border-box',
          transition: 'all 0.3s ease'
        }}>
        </div>
      )}
      
      {/* 搜索面板 - 放在编辑区顶层，简洁样式 */}
      {showSearch && (
        <div style={{
          position: 'absolute',
          top: 0, // 恢复到顶部，因为搜索时操作栏会隐藏
          left: 0,
          right: 0,
          background: currentTheme.background,
          borderBottom: `1px solid ${currentTheme.buttonBorder}`,
          padding: isSticky ? '4px 8px' : (isPopup ? '6px 12px' : '8px 16px'), // 与工具栏保持一致
          minHeight: isSticky ? 'auto' : (isPopup ? '36px' : '40px'),
          boxSizing: 'border-box',
          zIndex: 150,
          display: 'flex',
          flexDirection: 'column',
          gap: isSticky ? '4px' : (isPopup ? '6px' : '8px'), // 与工具栏保持一致的间距
          boxShadow: '0 2px 8px rgba(0, 0, 0, 0.1)'
        }}>
          {/* 第一行：查找 */}
          <div style={{ display: 'flex', alignItems: 'center', gap: isSticky ? '4px' : '8px' }}>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              flex: 1,
              background: currentTheme.buttonBg,
              border: `1px solid ${currentTheme.buttonBorder}`,
              borderRadius: '4px',
              padding: isSticky ? '0 6px' : '0 8px' // 浮动便签模式下减少内边距
            }}>
              <span style={{ 
                fontSize: isSticky ? '11px' : '12px', // 浮动便签模式下减小图标
                color: currentTheme.textSecondary,
                marginRight: isSticky ? '6px' : '8px',
                minWidth: isSticky ? '20px' : '24px'
              }}>🔍</span>
              <input
                type="text"
                placeholder="Find"
                value={searchText}
                onChange={(e) => handleSearchTextChange(e.target.value)}
                className={`custom-search-input search-input-${editorId.current}`}
                style={{
                  flex: 1,
                  padding: isSticky ? '4px 0' : '6px 0', // 浮动便签模式下减少内边距
                  border: 'none',
                  background: 'transparent',
                  color: currentTheme.text,
                  fontSize: isSticky ? '11px' : '13px', // 浮动便签模式下减小字体
                  outline: 'none'
                }}
                onKeyDown={(e) => {
                  // 处理 Ctrl+F/Ctrl+R 快捷键
                  if ((e.ctrlKey || e.metaKey) && (e.key === 'f' || e.key === 'r')) {
                    e.preventDefault();
                    e.stopPropagation();
                    
                    if (e.key === 'f') {
                      if (!showReplace) {
                        // 当前只显示搜索，切换到替换模式
                        setShowReplace(true);
                      } else {
                        // 当前显示搜索+替换，隐藏整个面板
                        closeSearch();
                      }
                    } else if (e.key === 'r') {
                      if (!showReplace) {
                        // 直接显示替换模式
                        setShowReplace(true);
                      } else {
                        // 当前显示替换，关闭搜索面板
                        closeSearch();
                      }
                    }
                    return;
                  }
                  
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (e.shiftKey) {
                      // Shift+Enter 查找上一个（暂时用同样的逻辑）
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
                    width: isSticky ? '20px' : '24px', // 浮动便签模式下减小按钮
                    height: isSticky ? '20px' : '24px',
                    border: 'none',
                    background: 'transparent',
                    color: currentTheme.text,
                    cursor: 'pointer',
                    borderRadius: '2px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: isSticky ? '10px' : '12px' // 浮动便签模式下减小字体
                  }}
                  title="Find next (Enter)"
                >
                  ↓
                </button>
                <button
                  onClick={handleFindPrev}
                  style={{
                    width: isSticky ? '20px' : '24px', // 浮动便签模式下减小按钮
                    height: isSticky ? '20px' : '24px',
                    border: 'none',
                    background: 'transparent',
                    color: currentTheme.text,
                    cursor: 'pointer',
                    borderRadius: '2px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: isSticky ? '10px' : '12px' // 浮动便签模式下减小字体
                  }}
                  title="Find previous (Shift+Enter)"
                >
                  ↑
                </button>
                {/* 匹配计数显示 */}
                <span style={{
                  fontSize: isSticky ? '9px' : '11px', // 浮动便签模式下减小字体
                  color: currentTheme.textSecondary,
                  marginLeft: isSticky ? '2px' : '4px', // 减小间距
                  minWidth: isSticky ? '35px' : '45px', // 进一步减小宽度
                  textAlign: 'right'
                }}>
                  {getMatchDisplay()}
                </span>
              </div>
            </div>
            
            {/* 选项按钮 */}
            <div style={{ display: 'flex', alignItems: 'center', gap: isSticky ? '2px' : '4px' }}>
              <button
                onClick={() => setSearchCaseSensitive(!searchCaseSensitive)}
                style={{
                  width: isSticky ? '20px' : '24px', // 浮动便签模式下减小按钮
                  height: isSticky ? '24px' : '28px',
                  border: `1px solid ${currentTheme.buttonBorder}`,
                  background: searchCaseSensitive ? currentTheme.primaryButton : 'transparent',
                  color: searchCaseSensitive ? '#fff' : currentTheme.text,
                  cursor: 'pointer',
                  borderRadius: '3px',
                  fontSize: isSticky ? '9px' : '11px', // 浮动便签模式下减小字体
                  fontWeight: 'bold'
                }}
                title="Case-sensitive"
              >
                Aa
              </button>
              <button
                onClick={() => setSearchRegex(!searchRegex)}
                style={{
                  width: isSticky ? '20px' : '24px', // 浮动便签模式下减小按钮
                  height: isSticky ? '24px' : '28px',
                  border: `1px solid ${currentTheme.buttonBorder}`,
                  background: searchRegex ? currentTheme.primaryButton : 'transparent',
                  color: searchRegex ? '#fff' : currentTheme.text,
                  cursor: 'pointer',
                  borderRadius: '3px',
                  fontSize: isSticky ? '9px' : '11px', // 浮动便签模式下减小字体
                  fontWeight: 'bold'
                }}
                title="Regex"
              >
                .*
              </button>
              <button
                onClick={closeSearch}
                style={{
                  width: isSticky ? '20px' : '24px', // 浮动便签模式下减小按钮
                  height: isSticky ? '24px' : '28px',
                  border: 'none',
                  background: 'transparent',
                  color: currentTheme.textSecondary,
                  cursor: 'pointer',
                  borderRadius: '3px',
                  fontSize: isSticky ? '12px' : '14px', // 浮动便签模式下减小字体
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
                title="Close (Esc)"
              >
                ×
              </button>
            </div>
          </div>
          
          {/* 第二行：替换 */}
          {showReplace && (
          <div style={{ display: 'flex', alignItems: 'center', gap: isSticky ? '4px' : '8px' }}>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              flex: 1,
              background: currentTheme.buttonBg,
              border: `1px solid ${currentTheme.buttonBorder}`,
              borderRadius: '4px',
              padding: isSticky ? '0 6px' : '0 8px' // 浮动便签模式下减少内边距
            }}>
              <span style={{ 
                fontSize: isSticky ? '11px' : '12px', // 浮动便签模式下减小图标
                color: currentTheme.textSecondary,
                marginRight: isSticky ? '6px' : '8px',
                minWidth: isSticky ? '20px' : '24px'
              }}>🔄</span>
              <input
                type="text"
                placeholder="Replace with"
                value={replaceText}
                onChange={(e) => setReplaceText(e.target.value)}
                style={{
                  flex: 1,
                  padding: isSticky ? '4px 0' : '6px 0', // 浮动便签模式下减少内边距
                  border: 'none',
                  background: 'transparent',
                  color: currentTheme.text,
                  fontSize: isSticky ? '11px' : '13px', // 浮动便签模式下减小字体
                  outline: 'none'
                }}
                onKeyDown={(e) => {
                  // 处理 Ctrl+F/Ctrl+R 快捷键
                  if ((e.ctrlKey || e.metaKey) && (e.key === 'f' || e.key === 'r')) {
                    e.preventDefault();
                    e.stopPropagation();
                    
                    // 在替换框中按 Ctrl+F 或 Ctrl+R，隐藏整个搜索面板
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
            <div style={{ display: 'flex', alignItems: 'center', gap: isSticky ? '2px' : '4px' }}>
              <button
                onClick={handleReplace}
                style={{
                  padding: isSticky ? '2px 4px' : '4px 8px', // 浮动便签模式下减小内边距但确保足够空间
                  border: `1px solid ${currentTheme.buttonBorder}`,
                  background: currentTheme.buttonBg,
                  color: currentTheme.text,
                  cursor: 'pointer',
                  borderRadius: '3px',
                  fontSize: isSticky ? '9px' : '11px', // 浮动便签模式下减小字体
                  height: isSticky ? '24px' : '28px', // 浮动便签模式下减小高度
                  minWidth: isSticky ? '28px' : 'auto', // 确保最小宽度
                  whiteSpace: 'nowrap', // 防止文字换行
                  overflow: 'hidden' // 隐藏溢出内容
                }}
                title="Replace current"
              >
                {isSticky ? 'Replace' : 'Replace'}
              </button>
              <button
                onClick={handleReplaceAll}
                style={{
                  padding: isSticky ? '2px 4px' : '4px 8px', // 浮动便签模式下减小内边距但确保足够空间
                  border: `1px solid ${currentTheme.buttonBorder}`,
                  background: currentTheme.buttonBg,
                  color: currentTheme.text,
                  cursor: 'pointer',
                  borderRadius: '3px',
                  fontSize: isSticky ? '9px' : '11px', // 浮动便签模式下减小字体
                  height: isSticky ? '24px' : '28px', // 浮动便签模式下减小高度
                  minWidth: isSticky ? '28px' : 'auto', // 确保最小宽度
                  whiteSpace: 'nowrap', // 防止文字换行
                  overflow: 'hidden' // 隐藏溢出内容
                }}
                title="Replace all"
              >
                {isSticky ? 'All' : 'All'}
              </button>
              {/* 占位保持对齐 */}
              <div style={{ width: isSticky ? '35px' : '56px' }} />
            </div>
          </div>
          )}
        </div>
      )}
      
      {/* 编辑器容器 - 占满全部空间 */}
      <div style={{ 
        flex: 1, 
        background: currentTheme.background,
        overflow: 'hidden', // 防止外部滚动条
        minHeight: 0, // 重要：允许flex收缩
        position: 'relative',
        transition: 'background-color 0.3s ease',
        paddingTop: showSearch ? (showReplace ? (isPopup ? '64px' : '96px') : (isPopup ? '32px' : '48px')) : '0' // 为搜索面板预留空间
      }}>
        <CodeMirror
          value={value}
          onChange={onChange}
          theme={theme === 'dark' ? oneDark : undefined}
          extensions={[
            json(),
            placeholderExtension,
            formatKeymap,
            wrap ? EditorView.lineWrapping : [],
            searchHighlightField, // 添加搜索高亮字段
            EditorView.theme({
              '&': {
                fontSize: `${fontSize}px`,
                fontFamily: '"JetBrains Mono", "Consolas", "Monaco", monospace',
                height: '100%',
                backgroundColor: currentTheme.background
              },
              '.cm-content': {
                padding: isPopup ? '12px' : '16px', // 恢复到原始的简单padding
                minHeight: '100%',
                color: currentTheme.text,
                backgroundColor: currentTheme.background
              },
              '.cm-focused': {
                outline: 'none'
              },
              '.cm-editor': {
                height: '100%',
                backgroundColor: currentTheme.background
              },
              '.cm-scroller': {
                height: '100%',
                scrollbarWidth: 'thin',
                scrollbarColor: `${currentTheme.scrollbarThumb} ${currentTheme.scrollbarBg}`,
                backgroundColor: currentTheme.background
              },
              '.cm-scroller::-webkit-scrollbar': {
                width: isPopup ? '4px' : '6px',
                height: isPopup ? '4px' : '6px'
              },
              '.cm-scroller::-webkit-scrollbar-track': {
                background: currentTheme.scrollbarBg,
                borderRadius: 0
              },
              '.cm-scroller::-webkit-scrollbar-thumb': {
                background: currentTheme.scrollbarThumb,
                borderRadius: isPopup ? '2px' : '3px',
                border: 'none'
              },
              '.cm-scroller::-webkit-scrollbar-thumb:hover': {
                background: currentTheme.scrollbarThumbHover
              },
              '.cm-scroller::-webkit-scrollbar-corner': {
                background: currentTheme.scrollbarBg
              },
              '.cm-gutters': {
                backgroundColor: currentTheme.lineNumberBg,
                color: currentTheme.lineNumber,
                border: 'none'
              },
              '.cm-activeLineGutter': {
                backgroundColor: currentTheme.lineNumberBg
              },
              '.cm-activeLine': {
                backgroundColor: currentTheme.activeLine
              },
              // 正确设置选中背景色 - CodeMirror 6 标准方法
              '.cm-selectionBackground': {
                backgroundColor: theme === 'dark' ? 'rgb(74, 144, 226)' : '#b3d4fc',
                color: theme === 'dark' ? '#ffffff' : '#000000'
              },
              '.cm-focused .cm-selectionBackground': {
                backgroundColor: theme === 'dark' ? 'rgb(74, 144, 226)' : '#b3d4fc',
                color: theme === 'dark' ? '#ffffff' : '#000000'
              },
              // 确保选中文字在所有情况下都有正确的颜色
              '&.cm-focused .cm-selectionBackground': {
                backgroundColor: theme === 'dark' ? 'rgb(74, 144, 226)' : '#b3d4fc',
                color: theme === 'dark' ? '#ffffff' : '#000000'
              },
              // 浏览器原生选中样式 - 作为后备方案
              '.cm-editor ::selection': {
                backgroundColor: theme === 'dark' ? 'rgb(74, 144, 226)' : '#b3d4fc',
                color: theme === 'dark' ? '#ffffff' : '#000000'
              },
              '.cm-cursor': {
                borderLeftColor: theme === 'dark' ? '#a9b7c6' : '#24292e'
              },
              '.cm-dropCursor': {
                borderLeftColor: theme === 'dark' ? '#4a90e2' : '#0366d6'
              },
              // JSON语法高亮
              '.cm-string': {
                color: theme === 'dark' ? '#6A8759' : '#032f62'
              },
              '.cm-number': {
                color: theme === 'dark' ? '#6897BB' : '#005cc5'
              },
              '.cm-property': {
                color: theme === 'dark' ? '#9876AA' : '#6f42c1'
              },
              '.cm-keyword': {
                color: theme === 'dark' ? '#CC7832' : '#d73a49'
              }
            })
          ]}
          style={{
            height: '100%',
            width: '100%'
          }}
          ref={editorRef}
        />
      </div>
    </div>
  );
} 