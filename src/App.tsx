import React, { useEffect, useState } from 'react';
import NoteList from './components/NoteList';
import Editor from './components/Editor';
import FloatingSticky from './components/FloatingSticky';
import CustomAlert from './components/CustomAlert';
import UserManual from './components/UserManual';
import { CONFIG } from './config';

export interface Note {
  id: string;
  title: string;
  content: string;
}

const STORAGE_KEY = 'plexcodeeditor_notes';
const STICKY_POSITIONS_KEY = 'plexcodeeditor_sticky_positions'; // 新增：便签位置存储key
const SETTINGS_KEY = 'plexcodeeditor_settings'; // 新增：设置存储key
const LAST_ACTIVE_NOTE_KEY = 'plexcodeeditor_last_active_note'; // 新增：最后打开的笔记存储key

function loadNotes(): Promise<Note[]> {
  return new Promise(resolve => {
    chrome.storage.local.get([STORAGE_KEY], result => {
      resolve(result[STORAGE_KEY] || []);
    });
  });
}

function saveNotes(notes: Note[]) {
  chrome.storage.local.set({ [STORAGE_KEY]: notes });
}

// 新增：加载设置
function loadSettings(): Promise<{ theme: 'dark' | 'light'; fontSize: number }> {
  return new Promise(resolve => {
    chrome.storage.local.get([SETTINGS_KEY], result => {
      resolve(result[SETTINGS_KEY] || { theme: 'dark', fontSize: 13 }); // 确保默认为深色主题
    });
  });
}

// 新增：保存设置
function saveSettings(settings: { theme: 'dark' | 'light'; fontSize: number }) {
  chrome.storage.local.set({ [SETTINGS_KEY]: settings });
}

// 新增：加载便签位置
function loadStickyPositions(): Promise<Record<string, { x: number; y: number }>> {
  return new Promise(resolve => {
    chrome.storage.local.get([STICKY_POSITIONS_KEY], result => {
      resolve(result[STICKY_POSITIONS_KEY] || {});
    });
  });
}

// 新增：保存便签位置
function saveStickyPositions(positions: Record<string, { x: number; y: number }>) {
  chrome.storage.local.set({ [STICKY_POSITIONS_KEY]: positions });
}

// 新增：加载最后打开的笔记ID
function loadLastActiveNote(): Promise<string | null> {
  return new Promise(resolve => {
    chrome.storage.local.get([LAST_ACTIVE_NOTE_KEY], result => {
      resolve(result[LAST_ACTIVE_NOTE_KEY] || null);
    });
  });
}

// 新增：保存最后打开的笔记ID
function saveLastActiveNote(noteId: string) {
  chrome.storage.local.set({ [LAST_ACTIVE_NOTE_KEY]: noteId });
}

// 新增：智能布局工具函数
function findOptimalPosition(
  newSize: { width: number; height: number },
  existingWindows: Array<{ position: { x: number; y: number }; size: { width: number; height: number } }>,
  viewportWidth: number = window.innerWidth,
  viewportHeight: number = window.innerHeight
): { x: number; y: number } {
  const margin = 20;
  const step = 30;
  
  // 简单的位置查找算法：避免重叠
  for (let x = margin; x <= viewportWidth - newSize.width - margin; x += step) {
    for (let y = margin; y <= viewportHeight - newSize.height - margin; y += step) {
      const newWindow = { 
        position: { x, y }, 
        size: newSize 
      };
      
      // 检查是否与现有窗口重叠
      const hasOverlap = existingWindows.some(existing => {
        return !(
          newWindow.position.x + newWindow.size.width <= existing.position.x ||
          existing.position.x + existing.size.width <= newWindow.position.x ||
          newWindow.position.y + newWindow.size.height <= existing.position.y ||
          existing.position.y + existing.size.height <= newWindow.position.y
        );
      });
      
      if (!hasOverlap) {
        return { x, y };
      }
    }
  }
  
  // 如果找不到不重叠的位置，返回默认位置
  return { x: margin, y: margin };
}

function smartArrangeWindows(
  windows: Array<{ id: string; position: { x: number; y: number }; size: { width: number; height: number } }>
): Array<{ id: string; position: { x: number; y: number }; size: { width: number; height: number } }> {
  const margin = 20;
  const spacing = 20;
  let currentX = margin;
  let currentY = margin;
  let maxHeightInRow = 0;
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  
  return windows.map((windowItem, index) => {
    // 检查是否需要换行
    if (currentX + windowItem.size.width > viewportWidth - margin) {
      currentX = margin;
      currentY += maxHeightInRow + spacing;
      maxHeightInRow = 0;
    }
    
    // 确保不超出底部边界
    if (currentY + windowItem.size.height > viewportHeight - margin) {
      currentY = margin; // 重新开始
    }
    
    const newPosition = { x: currentX, y: currentY };
    
    // 更新位置
    currentX += windowItem.size.width + spacing;
    maxHeightInRow = Math.max(maxHeightInRow, windowItem.size.height);
    
    return {
      ...windowItem,
      position: newPosition
    };
  });
}

function cascadeLayout(
  windows: Array<{ id: string; position: { x: number; y: number }; size: { width: number; height: number } }>
): Array<{ id: string; position: { x: number; y: number }; size: { width: number; height: number } }> {
  const startX = 20;
  const startY = 80;
  const offsetX = 25;
  const offsetY = 25;
  
  return windows.map((window, index) => ({
    ...window,
    position: {
      x: startX + (index * offsetX),
      y: startY + (index * offsetY)
    }
  }));
}

function gridLayout(
  windows: Array<{ id: string; position: { x: number; y: number }; size: { width: number; height: number } }>
): Array<{ id: string; position: { x: number; y: number }; size: { width: number; height: number } }> {
  if (windows.length === 0) return [];
  
  const margin = 20;
  const spacing = 15;
  const cols = Math.ceil(Math.sqrt(windows.length));
  const rows = Math.ceil(windows.length / cols);
  
  // 计算平均大小
  const avgWidth = windows.reduce((sum, w) => sum + w.size.width, 0) / windows.length;
  const avgHeight = windows.reduce((sum, w) => sum + w.size.height, 0) / windows.length;
  
  const cellWidth = avgWidth + spacing;
  const cellHeight = avgHeight + spacing;
  
  return windows.map((win, index) => {
    const col = index % cols;
    const row = Math.floor(index / cols);
    
    const x = margin + col * cellWidth;
    const y = margin + row * cellHeight;
    
    return {
      ...win,
      position: { x, y }
    };
  });
}

export default function App({ isPopup = false }) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState(false); // 新增：标题编辑状态
  const [tempTitle, setTempTitle] = useState(''); // 新增：临时标题
  
  // 新增：浮动便签状态 - 升级为支持大小调整
  const [floatingStickies, setFloatingStickies] = useState<{
    id: string;
    noteId: string;
    visible: boolean;
    position: { x: number; y: number };
    size: { width: number; height: number }; // 新增：大小信息
    isMinimized: boolean;
    zIndex: number; // 新增：层级管理
  }[]>([]);

  // 主题和字体设置状态
  const [theme, setTheme] = useState<'dark' | 'light'>('dark'); // 强制默认深色主题
  const [fontSize, setFontSize] = useState<number>(13);

  // 自定义弹框状态
  const [alertState, setAlertState] = useState<{
    visible: boolean;
    title?: string;
    message: string;
    type?: 'info' | 'warning' | 'error' | 'success';
    onConfirm?: () => void;
    onCancel?: () => void;
    confirmText?: string;
    cancelText?: string;
  } | null>(null);

  // 操作手册显示状态
  const [showManual, setShowManual] = useState(false);

  // 显示自定义弹框的函数
  const showAlert = (options: {
    title?: string;
    message: string;
    type?: 'info' | 'warning' | 'error' | 'success';
    confirmText?: string;
    cancelText?: string;
    onConfirm?: () => void;
    onCancel?: () => void;
  }) => {
    setAlertState({
      visible: true,
      ...options,
      onConfirm: options.onConfirm || (() => {
        setAlertState(null);
      })
    });
  };

  // 隐藏弹框
  const hideAlert = () => {
    setAlertState(null);
  };

  // 显示操作手册
  const showUserManual = () => {
    setShowManual(true);
  };

  // 隐藏操作手册
  const hideUserManual = () => {
    setShowManual(false);
  };

  // 主题切换函数
  const toggleTheme = () => {
    const newTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(newTheme);
    saveSettings({ theme: newTheme, fontSize });
  };

  // 字体大小调节函数
  const increaseFontSize = () => {
    const newSize = Math.min(fontSize + 1, 20); // 最大20px
    setFontSize(newSize);
    saveSettings({ theme, fontSize: newSize });
  };

  const decreaseFontSize = () => {
    const newSize = Math.max(fontSize - 1, 10); // 最小10px
    setFontSize(newSize);
    saveSettings({ theme, fontSize: newSize });
  };

  useEffect(() => {
    // 加载设置
    loadSettings().then(settings => {
      setTheme(settings.theme);
      setFontSize(settings.fontSize);
    });

    // 加载笔记和最后打开的笔记
    Promise.all([loadNotes(), loadLastActiveNote()]).then(([loadedNotes, lastActiveNoteId]) => {
      setNotes(loadedNotes);
      
      // 如果有笔记，设置最后打开的笔记或第一个笔记为活动笔记
      if (loadedNotes.length > 0) {
        if (lastActiveNoteId && loadedNotes.find(note => note.id === lastActiveNoteId)) {
          setActiveId(lastActiveNoteId);
        } else {
          setActiveId(loadedNotes[0].id);
        }
      }
    });

    // 加载便签位置
    loadStickyPositions().then(positions => {
      // 这里可以用于恢复便签位置，暂时不实现
    });
  }, []);

  useEffect(() => {
    saveNotes(notes);
  }, [notes]);

  const activeNote = notes.find(n => n.id === activeId) || notes[0];

  const handleAdd = () => {
    const id = Date.now().toString();
    
    // 自动生成带序号的笔记标题
    const existingNumbers = notes
      .map(note => {
        // Match "New Note" or "New NoteN" format (no spaces)
        const match = note.title.match(/^New Note(\d+)?$/);
        if (match) {
          return match[1] ? parseInt(match[1]) : 1; // If no number, default to 1
        }
        return 0; // Return 0 for non-"New Note" format
      })
      .filter(num => num > 0) // Filter out 0s
      .sort((a, b) => a - b); // Sort
    
    // Find the next available number
    let nextNumber = 1;
    for (const num of existingNumbers) {
      if (num === nextNumber) {
        nextNumber++;
      } else {
        break; // Found a gap
      }
    }
    
    // 生成新标题（无空格）
    const newTitle = nextNumber === 1 ? 'New Note' : `New Note${nextNumber}`;
    
    const newNote = { id, title: newTitle, content: '' };
    setNotes([...notes, newNote]); // 添加到尾部
    setActiveId(id);
  };

  const handleDelete = (id: string) => {
    const idx = notes.findIndex(n => n.id === id);
    const newNotes = notes.filter(n => n.id !== id);
    setNotes(newNotes);
    
    if (activeId === id && newNotes.length > 0) {
      // 优先选择被删除笔记的上一个笔记
      let newActiveId: string | null = null;
      
      if (idx > 0) {
        // 如果不是第一个笔记，选择上一个笔记
        newActiveId = newNotes[idx - 1]?.id || null;
      } else {
        // 如果是第一个笔记，选择下一个笔记（原来的第二个）
        newActiveId = newNotes[0]?.id || null;
      }
      
      setActiveId(newActiveId);
    } else if (activeId === id) {
      // 如果没有剩余笔记
      setActiveId(null);
    }
  };

  const handleRename = (id: string, title: string) => {
    setNotes(notes.map(n => n.id === id ? { ...n, title } : n));
  };

  const handleSelect = (id: string) => {
    setActiveId(id);
    saveLastActiveNote(id); // 保存最后打开的笔记
  };

  // 新增：处理笔记排序
  const handleReorder = (fromIndex: number, toIndex: number) => {
    const newNotes = [...notes];
    const [movedNote] = newNotes.splice(fromIndex, 1);
    newNotes.splice(toIndex, 0, movedNote);
    setNotes(newNotes);
    saveNotes(newNotes);
  };

  const handleContentChange = (content: string) => {
    if (activeId) {
      const newNotes = notes.map(note => 
        note.id === activeId ? { ...note, content } : note
      );
      setNotes(newNotes);
      // 立即保存到存储，避免撤销时出现其他笔记内容
      saveNotes(newNotes);
    }
  };

  // 新增：开始编辑标题
  const handleStartTitleEdit = () => {
    if (activeNote) {
      setEditingTitle(true);
      setTempTitle(activeNote.title);
    }
  };

  // 新增：完成标题编辑
  const handleFinishTitleEdit = () => {
    if (activeId && tempTitle.trim()) {
      setNotes(prev => prev.map(note => 
        note.id === activeId ? { ...note, title: tempTitle.trim() } : note
      ));
    }
    setEditingTitle(false);
    setTempTitle('');
  };

  // 新增：取消标题编辑
  const handleCancelTitleEdit = () => {
    setEditingTitle(false);
    setTempTitle('');
  };

  // 新增：浮动便签处理函数 - 支持多便签和位置持久化
  const handleOpenFloatingSticky = async (noteId: string, targetPosition?: { x: number; y: number }) => {
    // 检查是否已经存在该便签
    const existingSticky = floatingStickies.find(s => s.noteId === noteId);
    if (existingSticky) {
      // 如果已存在，显示并移到前面
      setFloatingStickies(prev => prev.map(s => 
        s.noteId === noteId ? { ...s, visible: true } : s
      ));
      return;
    }

    // 确定最终位置
    let finalPosition: { x: number; y: number };
    
    if (targetPosition) {
      // 如果指定了目标位置（拖拽创建），使用该位置
      finalPosition = targetPosition;
    } else {
      // 否则使用保存的位置或智能计算位置
      const savedPositions = await loadStickyPositions();
      const savedPosition = savedPositions[noteId];

      if (savedPosition) {
        finalPosition = savedPosition;
      } else {
        // 智能位置计算：避免重叠
        const existingWindows = floatingStickies.map(s => ({
          id: s.id,
          position: s.position,
          size: s.size
        }));
        
        finalPosition = findOptimalPosition(
          { width: 350, height: 400 },
          existingWindows
        );
      }
    }

    // 创建新的浮动便签
    const newSticky = {
      id: `sticky-${Date.now()}`,
      noteId,
      visible: true,
      position: finalPosition,
      size: { width: 350, height: 400 }, // 默认大小
      isMinimized: false,
      zIndex: floatingStickies.length + 1000 // 确保新便签在最上层
    };

    setFloatingStickies(prev => [...prev, newSticky]);
  };

  // 新增：智能布局函数
  const handleSmartArrange = () => {
    
    if (floatingStickies.length === 0) {
      showAlert({
        type: 'warning',
        message: 'No floating stickies to arrange. Please create some first.',
        confirmText: 'OK'
      });
      return;
    }
    
    const windows = floatingStickies.map(s => ({
      id: s.id,
      position: s.position,
      size: s.size
    }));
    
    const arranged = smartArrangeWindows(windows);
    
    setFloatingStickies(prev => prev.map(sticky => {
      const arrangedWindow = arranged.find(w => w.id === sticky.id);
      return arrangedWindow 
        ? { ...sticky, position: arrangedWindow.position }
        : sticky;
    }));
    
  };

  // 新增：瀑布流布局
  const handleCascadeLayout = () => {
    
    if (floatingStickies.length === 0) {
      showAlert({
        type: 'warning',
        message: 'No floating stickies to arrange. Please create some first.',
        confirmText: 'OK'
      });
      return;
    }
    
    const windows = floatingStickies.map(s => ({
      id: s.id,
      position: s.position,
      size: s.size
    }));
    
    const cascaded = cascadeLayout(windows);
    
    setFloatingStickies(prev => prev.map(sticky => {
      const cascadedWindow = cascaded.find(w => w.id === sticky.id);
      return cascadedWindow 
        ? { ...sticky, position: cascadedWindow.position }
        : sticky;
    }));
    
  };

  // 新增：网格布局
  const handleGridLayout = () => {
    
    if (floatingStickies.length === 0) {
      showAlert({
        type: 'warning',
        message: 'No floating stickies to arrange. Please create some first.',
        confirmText: 'OK'
      });
      return;
    }
    
    const windows = floatingStickies.map(s => ({
      id: s.id,
      position: s.position,
      size: s.size
    }));
    
    const gridded = gridLayout(windows);
    
    setFloatingStickies(prev => prev.map(sticky => {
      const griddedWindow = gridded.find(w => w.id === sticky.id);
      return griddedWindow 
        ? { ...sticky, position: griddedWindow.position }
        : sticky;
    }));
    
  };

  // 新增：关闭所有便签
  const handleCloseAllStickies = () => {
    setFloatingStickies([]);
  };

  const handleCloseFloatingSticky = (stickyId: string) => {
    setFloatingStickies(prev => prev.filter(s => s.id !== stickyId));
  };

  const handleUpdateStickyPosition = async (stickyId: string, position: { x: number; y: number }) => {
    // 更新状态
    setFloatingStickies(prev => prev.map(s => 
      s.id === stickyId ? { ...s, position } : s
    ));

    // 保存位置到存储
    const sticky = floatingStickies.find(s => s.id === stickyId);
    if (sticky) {
      const savedPositions = await loadStickyPositions();
      savedPositions[sticky.noteId] = position;
      saveStickyPositions(savedPositions);
    }
  };

  // 新增：大小调整处理
  const handleUpdateStickySize = (stickyId: string, size: { width: number; height: number }) => {
    setFloatingStickies(prev => prev.map(s => 
      s.id === stickyId ? { ...s, size } : s
    ));
  };

  // 新增：层级提升处理
  const handleBringToFront = (stickyId: string) => {
    setFloatingStickies(prev => {
      const maxZ = Math.max(...prev.map(s => s.zIndex));
      return prev.map(s => 
        s.id === stickyId ? { ...s, zIndex: maxZ + 1 } : s
      );
    });
  };

  const handleToggleStickyMinimize = (stickyId: string) => {
    setFloatingStickies(prev => prev.map(s => 
      s.id === stickyId ? { ...s, isMinimized: !s.isMinimized } : s
    ));
  };

  // IDEA 样式侧边栏宽度
  const sidebarWidth = isPopup ? 120 : 220;

  // 主题样式定义
  const themeStyles = {
    dark: {
      background: '#2b2b2b',
      sidebar: '#3c3f41',
      border: '#515658',
      text: '#a9b7c6',
      textSecondary: '#808080',
      activeBackground: '#214283',
      hoverBackground: '#323232',
      buttonPrimary: '#4a90e2',
      buttonSecondary: '#629755',
      buttonDanger: '#ff4444',
      titleBar: '#3c3f41',
      editor: '#2b2b2b',
      lineNumber: '#606366',
      lineNumberBg: '#313335'
    },
    light: {
      background: '#fafafa', // 改为稍灰的背景，更接近图一风格
      sidebar: '#f5f5f5',
      border: '#d0d7de', // 使用更明显的边框色
      text: '#24292f', // 稍微调整文字色
      textSecondary: '#656d76',
      activeBackground: '#0969da', // 调整激活背景色
      hoverBackground: '#f3f4f6',
      buttonPrimary: '#0969da',
      buttonSecondary: '#1a7f37',
      buttonDanger: '#cf222e',
      titleBar: '#fafafa', // 与背景色保持一致
      editor: '#fafafa', // 与背景色保持一致
      lineNumber: '#656d76',
      lineNumberBg: '#f6f8fa'
    }
  };

  const currentTheme = themeStyles[theme];

  return (
    <div style={{ 
      display: 'flex', 
      height: '100vh', // 使用视口高度
      width: '100vw', // 使用视口宽度
      background: currentTheme.background,
      fontFamily: '"JetBrains Mono", "Consolas", "Monaco", monospace',
      overflow: 'hidden',
      transition: 'all 0.3s ease',
      margin: 0, // 确保没有外边距
      padding: 0, // 完全去掉padding
      // 移除固定定位，让滚动条正确显示在编辑器内部
      position: 'relative'
    }}>
      {/* 全局滚动条样式 - 修复颜色问题 */}
      <style>
        {`
          /* 完全隐藏页面级别的滚动条 - 使用更强的选择器 */
          html, body, * {
            box-sizing: border-box !important;
          }
          html {
            overflow: hidden !important;
            height: 100vh !important;
            width: 100vw !important;
            margin: 0 !important;
            padding: 0 !important;
            max-width: 100vw !important;
            max-height: 100vh !important;
          }

          body {
            overflow: hidden !important;
            height: 100vh !important;
            width: 100vw !important;
            margin: 0 !important;
            padding: 0 !important;
            max-width: 100vw !important;
            max-height: 100vh !important;
          }
          /* 隐藏根容器的滚动条 */
          #root {
            overflow: hidden !important;
            height: 100vh !important;
            width: 100vw !important;
            max-width: 100vw !important;
            max-height: 100vh !important;
          }

          /* 强制隐藏所有可能的滚动条 */
          html::-webkit-scrollbar,
          body::-webkit-scrollbar {
            display: none !important;
            width: 0 !important;
            height: 0 !important;
          }

          /* 仅为非编辑器区域设置滚动条样式 */
          .note-list::-webkit-scrollbar {
            width: 12px;
            height: 12px;
          }
          .note-list::-webkit-scrollbar-track {
            background: ${theme === 'dark' ? '#2b2b2b' : '#ffffff'};
            border-radius: 0;
          }
          .note-list::-webkit-scrollbar-thumb {
            background: ${theme === 'dark' ? '#515658' : '#c1c1c1'};
            border-radius: 0;
            border: none;
            transition: background 0.2s ease;
          }
          .note-list::-webkit-scrollbar-thumb:hover {
            background: ${theme === 'dark' ? '#626466' : '#a8a8a8'};
          }
          .note-list::-webkit-scrollbar-corner {
            background: ${theme === 'dark' ? '#2b2b2b' : '#ffffff'};
          }
        `}
      </style>
      <NoteList
        notes={notes}
        activeId={activeNote?.id}
        theme={theme}
        onAdd={handleAdd}
        onDelete={handleDelete}
        onRename={handleRename}
        onSelect={handleSelect}
        onReorder={handleReorder} // 修改：所有模式都支持排序
        onOpenFloatingSticky={!isPopup ? handleOpenFloatingSticky : undefined} // 只在editor页面显示
        isPopup={isPopup}
        style={{ 
          width: sidebarWidth, 
          minWidth: sidebarWidth, 
          maxWidth: sidebarWidth, 
          borderRight: `1px solid ${currentTheme.border}`,
          background: currentTheme.sidebar,
          boxShadow: '1px 0 3px rgba(0, 0, 0, 0.3)',
          transition: 'all 0.3s ease'
        }}
      />
      <div
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          height: '100%',
          width: '100%',
          background: currentTheme.background,
          overflow: 'hidden',
          transition: 'background-color 0.3s ease'
        }}
      >
        {activeNote ? (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              height: '100%',
              width: '100%',
              background: currentTheme.background, // 使用主题背景色而不是硬编码的黑色
              overflow: 'hidden'
            }}
          >
            {/* IDEA 样式标题栏 */}
            <div style={{ 
              padding: isPopup ? '10px 16px' : '12px 20px', 
              borderBottom: `1px solid ${currentTheme.border}`,
              fontWeight: 400, 
              fontSize: isPopup ? 13 : 14, 
              color: currentTheme.text,
              background: currentTheme.titleBar,
              textAlign: 'left',
              flexShrink: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between', // 左右分布
              height: isPopup ? '36px' : '40px', // 减少高度
              boxSizing: 'border-box', // 确保padding包含在高度内
              transition: 'all 0.3s ease'
            }}>
              {/* 左侧标题区域 */}
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                flex: 1,
                minWidth: 0 // 允许收缩
              }}>
                <div style={{
                  width: 16,
                  height: 16,
                  background: '#6897bb', // IDEA 蓝色
                  borderRadius: 2,
                  flexShrink: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 10,
                  color: '#fff',
                  fontWeight: 'bold'
                }}>J</div>
                
                {editingTitle ? (
                  // 编辑模式：显示输入框
                  <input
                    style={{
                      flex: 1,
                      background: currentTheme.background,
                      border: `1px solid ${currentTheme.buttonPrimary}`,
                      color: currentTheme.text,
                      padding: '4px 8px',
                      borderRadius: 4,
                      fontSize: isPopup ? 13 : 14,
                      fontWeight: 400,
                      outline: 'none',
                      fontFamily: 'inherit',
                      lineHeight: '1.4',
                      marginRight: 8,
                      transition: 'all 0.3s ease'
                    }}
                    value={tempTitle}
                    autoFocus
                    onChange={e => setTempTitle(e.target.value)}
                    onBlur={handleFinishTitleEdit}
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        handleFinishTitleEdit();
                      } else if (e.key === 'Escape') {
                        handleCancelTitleEdit();
                      }
                    }}
                    placeholder="Enter title..."
                  />
                ) : (
                  // 显示模式：标题和编辑按钮，智能调整位置
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    flex: 1,
                    minWidth: 0,
                    marginRight: isPopup ? 16 : 0 // 为右侧按钮预留空间
                  }}>
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      minWidth: 0,
                      maxWidth: '100%'
                    }}>
                      <span style={{
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        lineHeight: '1.4',
                        marginRight: 4 // 与编辑按钮的间距
                      }}>
                        {activeNote.title}
                      </span>
                      
                      {/* 编辑按钮 - 紧贴标题尾部 */}
                      <button
                        style={{
                          width: 16,
                          height: 16,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          borderRadius: 2,
                          background: 'transparent',
                          border: 'none',
                          color: theme === 'dark' ? 'rgba(169, 183, 198, 0.6)' : 'rgba(36, 41, 46, 0.6)',
                          fontSize: 11,
                          cursor: 'pointer',
                          transition: 'all 0.2s ease',
                          flexShrink: 0,
                          opacity: 0.7
                        }}
                        onMouseOver={e => {
                          e.currentTarget.style.background = currentTheme.hoverBackground;
                          e.currentTarget.style.color = currentTheme.text;
                          e.currentTarget.style.opacity = '1';
                        }}
                        onMouseOut={e => {
                          e.currentTarget.style.background = 'transparent';
                          e.currentTarget.style.color = theme === 'dark' ? 'rgba(169, 183, 198, 0.6)' : 'rgba(36, 41, 46, 0.6)';
                          e.currentTarget.style.opacity = '0.7';
                        }}
                        onClick={handleStartTitleEdit}
                        title="Edit title"
                      >
                        ✏️
                      </button>
                    </div>
                  </div>
                )}
              </div>
              
              {/* 右侧控制区域 */}
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8
              }}>
                {/* 主题和字体控制 - 编辑器模式 */}
                {!isPopup && (
                  <>
                    <button
                      onClick={toggleTheme}
                      style={{
                        width: 28,
                        height: 28,
                        border: 'none',
                        borderRadius: 4,
                        background: 'transparent',
                        color: currentTheme.text,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 14,
                        transition: 'all 0.2s ease'
                      }}
                      onMouseOver={e => {
                        e.currentTarget.style.background = currentTheme.hoverBackground;
                      }}
                      onMouseOut={e => {
                        e.currentTarget.style.background = 'transparent';
                      }}
                      title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
                    >
                      {theme === 'dark' ? '🌞' : '🌙'}
                    </button>

                    <button
                      onClick={decreaseFontSize}
                      style={{
                        width: 24,
                        height: 24,
                        border: 'none',
                        borderRadius: 3,
                        background: 'transparent',
                        color: currentTheme.text,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 12,
                        fontWeight: 'bold',
                        transition: 'all 0.2s ease'
                      }}
                      onMouseOver={e => {
                        e.currentTarget.style.background = currentTheme.hoverBackground;
                      }}
                      onMouseOut={e => {
                        e.currentTarget.style.background = 'transparent';
                      }}
                      title="Decrease font size"
                      disabled={fontSize <= 10}
                    >
                      A-
                    </button>
                    
                    <span style={{
                      fontSize: 10,
                      color: currentTheme.textSecondary,
                      minWidth: 20,
                      textAlign: 'center'
                    }}>
                      {fontSize}
                    </span>
                    
                    <button
                      onClick={increaseFontSize}
                      style={{
                        width: 24,
                        height: 24,
                        border: 'none',
                        borderRadius: 3,
                        background: 'transparent',
                        color: currentTheme.text,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 12,
                        fontWeight: 'bold',
                        transition: 'all 0.2s ease'
                      }}
                      onMouseOver={e => {
                        e.currentTarget.style.background = currentTheme.hoverBackground;
                      }}
                      onMouseOut={e => {
                        e.currentTarget.style.background = 'transparent';
                      }}
                      title="Increase font size"
                      disabled={fontSize >= 20}
                    >
                      A+
                    </button>
                  </>
                )}

                {/* 主题和字体控制 - popup模式 */}
                {isPopup && (
                  <>
                    <button
                      onClick={toggleTheme}
                      style={{
                        width: 24,
                        height: 24,
                        border: 'none',
                        borderRadius: 3,
                        background: 'transparent',
                        color: currentTheme.text,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 12,
                        transition: 'all 0.2s ease'
                      }}
                      onMouseOver={e => {
                        e.currentTarget.style.background = currentTheme.hoverBackground;
                      }}
                      onMouseOut={e => {
                        e.currentTarget.style.background = 'transparent';
                      }}
                      title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
                    >
                      {theme === 'dark' ? '🌞' : '🌙'}
                    </button>

                    <button
                      onClick={decreaseFontSize}
                      style={{
                        width: 20,
                        height: 20,
                        border: 'none',
                        borderRadius: 2,
                        background: 'transparent',
                        color: currentTheme.text,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 10,
                        fontWeight: 'bold',
                        transition: 'all 0.2s ease'
                      }}
                      onMouseOver={e => {
                        e.currentTarget.style.background = currentTheme.hoverBackground;
                      }}
                      onMouseOut={e => {
                        e.currentTarget.style.background = 'transparent';
                      }}
                      title="Decrease font size"
                      disabled={fontSize <= 10}
                    >
                      A-
                    </button>
                    
                    <span style={{
                      fontSize: 9,
                      color: currentTheme.textSecondary,
                      minWidth: 16,
                      textAlign: 'center'
                    }}>
                      {fontSize}
                    </span>
                    
                    <button
                      onClick={increaseFontSize}
                      style={{
                        width: 20,
                        height: 20,
                        border: 'none',
                        borderRadius: 2,
                        background: 'transparent',
                        color: currentTheme.text,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 10,
                        fontWeight: 'bold',
                        transition: 'all 0.2s ease',
                        marginRight: 6
                      }}
                      onMouseOver={e => {
                        e.currentTarget.style.background = currentTheme.hoverBackground;
                      }}
                      onMouseOut={e => {
                        e.currentTarget.style.background = 'transparent';
                      }}
                      title="Increase font size"
                      disabled={fontSize >= 20}
                    >
                      A+
                    </button>
                  </>
                )}

                {/* 原有的popup打开按钮 */}
                {isPopup && (
                  <button
                    onClick={() => {
                      // 传递当前选中的笔记ID到编辑页面
                      const url = activeNote 
                        ? `${chrome.runtime.getURL('editor.html')}?activeId=${activeNote.id}`
                        : chrome.runtime.getURL('editor.html');
                      chrome.tabs.create({ url });
                      window.close();
                    }}
                    style={{
                      fontSize: 10,
                      padding: '4px 10px',
                      borderRadius: 4,
                      border: `1px solid ${currentTheme.buttonPrimary}`,
                      background: `linear-gradient(135deg, ${currentTheme.buttonPrimary} 0%, ${currentTheme.buttonPrimary}dd 100%)`,
                      color: 'white',
                      cursor: 'pointer',
                      fontWeight: 500,
                      transition: 'all 0.2s ease',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 3,
                      fontFamily: '"JetBrains Mono", "Consolas", "Monaco", monospace',
                      lineHeight: '1.2',
                      boxShadow: '0 1px 3px rgba(0, 0, 0, 0.3)',
                      flexShrink: 0,
                      boxSizing: 'border-box'
                    }}
                    onMouseOver={e => {
                      e.currentTarget.style.transform = 'translateY(-1px)';
                      e.currentTarget.style.boxShadow = '0 2px 6px rgba(0, 0, 0, 0.4)';
                    }}
                    onMouseOut={e => {
                      e.currentTarget.style.transform = 'translateY(0)';
                      e.currentTarget.style.boxShadow = '0 1px 3px rgba(0, 0, 0, 0.3)';
                    }}
                    title="Open in new page"
                  >
                    <span style={{ fontSize: 12 }}>⚡</span>
                    <span>Open</span>
                  </button>
                )}
              </div>
            </div>
            
            {/* 编辑器区域 */}
            <div style={{ 
              flex: 1, 
              minHeight: 0,
              width: '100%', 
              display: 'flex', 
              background: currentTheme.background,
              overflow: 'hidden',
              position: 'relative', // 为浮动工具栏提供定位基准
              transition: 'background-color 0.3s ease',
              marginBottom: isPopup ? '24px' : '22px' // 为popup模式底部工具栏预留更多空间
            }}>
              {/* 浮动布局控制工具栏 - 屏幕右侧居中竖向排列 */}
              {!isPopup && floatingStickies.length > 0 && (
                <div style={{
                  position: 'fixed',
                  top: '50%',
                  right: 16,
                  transform: 'translateY(-50%)',
                  zIndex: 2000, // 确保在便签之上
                  background: theme === 'dark' ? 'rgba(60, 63, 65, 0.95)' : 'rgba(248, 249, 250, 0.95)',
                  backdropFilter: 'blur(8px)',
                  WebkitBackdropFilter: 'blur(8px)',
                  border: `1px solid ${currentTheme.border}`,
                  borderRadius: '8px',
                  padding: '8px 6px',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 8,
                  boxShadow: theme === 'dark' ? '0 4px 16px rgba(0, 0, 0, 0.4)' : '0 4px 16px rgba(0, 0, 0, 0.1)',
                  transition: 'all 0.3s ease'
                }}>
                  <div style={{
                    fontSize: 10,
                    color: currentTheme.text,
                    marginBottom: 4,
                    fontWeight: '600',
                    textAlign: 'center'
                  }}>
                    {floatingStickies.length}
                  </div>
                  
                  <div style={{
                    width: '24px',
                    height: '1px',
                    background: currentTheme.border,
                    margin: '2px 0'
                  }} />
                  
                  <button
                    style={{
                      padding: '6px',
                      fontSize: 12,
                      borderRadius: 4,
                      border: `1px solid ${currentTheme.buttonPrimary}`,
                      background: theme === 'dark' ? 'rgba(74, 144, 226, 0.1)' : 'rgba(3, 102, 214, 0.1)',
                      color: currentTheme.buttonPrimary,
                      cursor: 'pointer',
                      transition: 'all 0.2s ease',
                      width: '32px',
                      height: '32px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                    onMouseOver={e => {
                      e.currentTarget.style.background = currentTheme.buttonPrimary;
                      e.currentTarget.style.color = '#ffffff';
                      e.currentTarget.style.transform = 'scale(1.05)';
                    }}
                    onMouseOut={e => {
                      e.currentTarget.style.background = theme === 'dark' ? 'rgba(74, 144, 226, 0.1)' : 'rgba(3, 102, 214, 0.1)';
                      e.currentTarget.style.color = currentTheme.buttonPrimary;
                      e.currentTarget.style.transform = 'scale(1)';
                    }}
                    onClick={() => {
                      handleSmartArrange();
                    }}
                    title="Smart arrange - avoid overlap"
                  >
                    🧠
                  </button>
                  
                  <button
                    style={{
                      padding: '6px',
                      fontSize: 12,
                      borderRadius: 4,
                      border: `1px solid ${currentTheme.buttonSecondary}`,
                      background: theme === 'dark' ? 'rgba(98, 151, 85, 0.1)' : 'rgba(40, 167, 69, 0.1)',
                      color: currentTheme.buttonSecondary,
                      cursor: 'pointer',
                      transition: 'all 0.2s ease',
                      width: '32px',
                      height: '32px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                    onMouseOver={e => {
                      e.currentTarget.style.background = currentTheme.buttonSecondary;
                      e.currentTarget.style.color = '#ffffff';
                      e.currentTarget.style.transform = 'scale(1.05)';
                    }}
                    onMouseOut={e => {
                      e.currentTarget.style.background = theme === 'dark' ? 'rgba(98, 151, 85, 0.1)' : 'rgba(40, 167, 69, 0.1)';
                      e.currentTarget.style.color = currentTheme.buttonSecondary;
                      e.currentTarget.style.transform = 'scale(1)';
                    }}
                    onClick={handleCascadeLayout}
                    title="Cascade layout - staggered"
                  >
                    📊
                  </button>
                  
                  <button
                    style={{
                      padding: '6px',
                      fontSize: 12,
                      borderRadius: 4,
                      border: theme === 'dark' ? '1px solid #cc7832' : '1px solid #e36209',
                      background: theme === 'dark' ? 'rgba(204, 120, 50, 0.1)' : 'rgba(227, 98, 9, 0.1)',
                      color: theme === 'dark' ? '#cc7832' : '#e36209',
                      cursor: 'pointer',
                      transition: 'all 0.2s ease',
                      width: '32px',
                      height: '32px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                    onMouseOver={e => {
                      e.currentTarget.style.background = theme === 'dark' ? '#cc7832' : '#e36209';
                      e.currentTarget.style.color = '#ffffff';
                      e.currentTarget.style.transform = 'scale(1.05)';
                    }}
                    onMouseOut={e => {
                      e.currentTarget.style.background = theme === 'dark' ? 'rgba(204, 120, 50, 0.1)' : 'rgba(227, 98, 9, 0.1)';
                      e.currentTarget.style.color = theme === 'dark' ? '#cc7832' : '#e36209';
                      e.currentTarget.style.transform = 'scale(1)';
                    }}
                    onClick={handleGridLayout}
                    title="Grid layout - even distribution"
                  >
                    ⚏
                  </button>
                  
                  <div style={{
                    width: '24px',
                    height: '1px',
                    background: currentTheme.border,
                    margin: '2px 0'
                  }} />
                  
                  <button
                    style={{
                      padding: '6px',
                      fontSize: 12,
                      borderRadius: 4,
                      border: `1px solid ${currentTheme.buttonDanger}`,
                      background: theme === 'dark' ? 'rgba(255, 68, 68, 0.1)' : 'rgba(211, 58, 73, 0.1)',
                      color: currentTheme.buttonDanger,
                      cursor: 'pointer',
                      transition: 'all 0.2s ease',
                      width: '32px',
                      height: '32px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                    onMouseOver={e => {
                      e.currentTarget.style.background = currentTheme.buttonDanger;
                      e.currentTarget.style.color = '#ffffff';
                      e.currentTarget.style.transform = 'scale(1.05)';
                    }}
                    onMouseOut={e => {
                      e.currentTarget.style.background = theme === 'dark' ? 'rgba(255, 68, 68, 0.1)' : 'rgba(211, 58, 73, 0.1)';
                      e.currentTarget.style.color = currentTheme.buttonDanger;
                      e.currentTarget.style.transform = 'scale(1)';
                    }}
                    onClick={handleCloseAllStickies}
                    title="Close all stickies"
                  >
                    ✕
                  </button>
                </div>
              )}
              
              <Editor 
                key={activeId} // 强制重新渲染编辑器，清除撤销历史
                value={activeNote.content} 
                onChange={handleContentChange} 
                isPopup={isPopup} 
                showAlert={showAlert}
                theme={theme}
                fontSize={fontSize}
              />
              {floatingStickies.map(sticky => {
                const note = notes.find(n => n.id === sticky.noteId);
                return note ? (
                  <FloatingSticky
                    key={sticky.id}
                    note={note}
                    visible={sticky.visible}
                    position={sticky.position}
                    size={sticky.size}
                    zIndex={sticky.zIndex}
                    theme={theme}
                    fontSize={fontSize}
                    onClose={() => handleCloseFloatingSticky(sticky.id)}
                    onToggle={() => handleToggleStickyMinimize(sticky.id)}
                    onUpdatePosition={(pos) => handleUpdateStickyPosition(sticky.id, pos)}
                    onContentChange={(content) => {
                      // 更新浮动便签的内容
                      setNotes(prev => prev.map(note => 
                        note.id === sticky.noteId ? { ...note, content } : note
                      ));
                    }}
                    onUpdateSize={(size) => handleUpdateStickySize(sticky.id, size)}
                    onBringToFront={() => handleBringToFront(sticky.id)}
                    isMinimized={sticky.isMinimized}
                    showAlert={showAlert}
                  />
                ) : null;
              })}
            </div>
          </div>
        ) : (
          <div style={{ 
            flex: 1, 
            display: 'flex', 
            alignItems: 'center', 
            justifyContent: 'center', 
            color: '#808080', // IDEA 灰色文字
            fontSize: isPopup ? 13 : 14,
            fontWeight: 400,
            background: '#2b2b2b'
          }}>
            <div style={{
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 16
            }}>
              <div style={{
                width: 48,
                height: 48,
                background: '#3c3f41',
                borderRadius: 8,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 20,
                color: '#6897bb'
              }}>📝</div>
              <div>
                <div style={{ marginBottom: 8 }}>Select a note to start editing</div>
                <div style={{ fontSize: isPopup ? 11 : 12, color: '#629755' }}>
                  Or click "+" to create a new note
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
      
      {/* Editor模式底部悬浮工具栏 */}
      {!isPopup && (
        <div style={{
          position: 'fixed',
          bottom: 0,
          left: 0,
          right: 0,
          height: '22px',
          background: theme === 'dark' 
            ? '#3c3f41' // 深色主题使用较深的灰色
            : '#f5f5f5', // 浅色主题使用浅灰色
          borderTop: `1px solid ${currentTheme.border}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'flex-end',
          padding: '0 8px',
          zIndex: 1000,
          boxShadow: theme === 'dark' 
            ? '0 -2px 8px rgba(0, 0, 0, 0.4)' 
            : '0 -2px 8px rgba(0, 0, 0, 0.15)'
        }}>
          <button
            onClick={() => {
              chrome.tabs.create({ url: CONFIG.GITHUB_URL });
            }}
            style={{
              width: '20px',
              height: '20px',
              borderRadius: '4px',
              border: 'none',
              background: 'transparent',
              cursor: 'pointer',
              transition: 'all 0.2s ease',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: 'none'
            }}
            onMouseOver={e => {
              e.currentTarget.style.background = currentTheme.hoverBackground;
              e.currentTarget.style.transform = 'translateY(-1px)';
              e.currentTarget.style.boxShadow = 'none';
            }}
            onMouseOut={e => {
              e.currentTarget.style.background = 'transparent';
              e.currentTarget.style.transform = 'translateY(0)';
              e.currentTarget.style.boxShadow = 'none';
            }}
            title="Visit GitHub repository"
          >
            <img
              src="github.png"
              alt="GitHub"
              style={{
                width: '16px',
                height: '16px',
                transition: 'all 0.2s ease'
              }}
            />
          </button>
          
          <button
            onClick={showManual ? hideUserManual : showUserManual}
            style={{
              width: '20px',
              height: '20px',
              borderRadius: '4px',
              border: 'none',
              background: 'transparent',
              cursor: 'pointer',
              transition: 'all 0.2s ease',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: 'none',
              marginLeft: '4px'
            }}
            onMouseOver={e => {
              e.currentTarget.style.background = currentTheme.hoverBackground;
              e.currentTarget.style.transform = 'translateY(-1px)';
              e.currentTarget.style.boxShadow = 'none';
            }}
            onMouseOut={e => {
              e.currentTarget.style.background = 'transparent';
              e.currentTarget.style.transform = 'translateY(0)';
              e.currentTarget.style.boxShadow = 'none';
            }}
            title={showManual ? "Close user manual" : "View user manual"}
          >
            <img
              src="quick_reference.png"
              alt="User Manual"
              style={{
                width: '18px',
                height: '18px',
                transition: 'all 0.2s ease'
              }}
            />
          </button>
        </div>
      )}
      
      {/* Popup模式底部悬浮工具栏 */}
      {isPopup && (
        <div style={{
          position: 'fixed',
          bottom: 0,
          left: 0,
          right: 0,
          height: '22px',
          background: theme === 'dark' 
            ? '#3c3f41' // 深色主题使用较深的灰色
            : '#f5f5f5', // 浅色主题使用浅灰色
          borderTop: `1px solid ${currentTheme.border}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'flex-end',
          padding: '0 8px',
          zIndex: 1000,
          boxShadow: theme === 'dark' 
            ? '0 -2px 8px rgba(0, 0, 0, 0.4)' 
            : '0 -2px 8px rgba(0, 0, 0, 0.15)'
        }}>
          <button
            onClick={() => {
              chrome.tabs.create({ url: CONFIG.GITHUB_URL });
            }}
            style={{
              width: '20px',
              height: '20px',
              borderRadius: '4px',
              border: 'none',
              background: 'transparent',
              cursor: 'pointer',
              transition: 'all 0.2s ease',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: 'none'
            }}
            onMouseOver={e => {
              e.currentTarget.style.background = currentTheme.hoverBackground;
              e.currentTarget.style.transform = 'translateY(-1px)';
              e.currentTarget.style.boxShadow = 'none';
            }}
            onMouseOut={e => {
              e.currentTarget.style.background = 'transparent';
              e.currentTarget.style.transform = 'translateY(0)';
              e.currentTarget.style.boxShadow = 'none';
            }}
            title="Visit GitHub repository"
          >
            <img
              src="github.png"
              alt="GitHub"
              style={{
                width: '16px', // 稍微增大一点
                height: '16px',
                // 移除所有滤镜，保持原始颜色
                transition: 'all 0.2s ease'
              }}
            />
          </button>
          
          <button
            onClick={showManual ? hideUserManual : showUserManual} // 改为根据当前状态切换
            style={{
              width: '20px',
              height: '20px',
              borderRadius: '4px',
              border: 'none',
              background: 'transparent',
              cursor: 'pointer',
              transition: 'all 0.2s ease',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: 'none',
              marginLeft: '4px' // 与GitHub按钮保持间距
            }}
            onMouseOver={e => {
              e.currentTarget.style.background = currentTheme.hoverBackground;
              e.currentTarget.style.transform = 'translateY(-1px)';
              e.currentTarget.style.boxShadow = 'none';
            }}
            onMouseOut={e => {
              e.currentTarget.style.background = 'transparent';
              e.currentTarget.style.transform = 'translateY(0)';
              e.currentTarget.style.boxShadow = 'none';
            }}
            title={showManual ? "Close user manual" : "View user manual"} // 根据状态显示不同的提示
          >
            <img
              src="quick_reference.png"
              alt="User Manual"
              style={{
                width: '18px', // 从16px增加到18px
                height: '18px', // 从16px增加到18px
                transition: 'all 0.2s ease'
              }}
            />
          </button>
        </div>
      )}
      
      {/* 自定义弹框 */}
      {alertState && (
        <CustomAlert
          visible={alertState.visible}
          title={alertState.title}
          message={alertState.message}
          type={alertState.type}
          onConfirm={alertState.onConfirm}
          onCancel={alertState.onCancel}
          confirmText={alertState.confirmText}
          cancelText={alertState.cancelText}
        />
      )}
      
      {/* 操作手册 */}
      <UserManual
        visible={showManual}
        onClose={hideUserManual}
        theme={theme}
      />
    </div>
  );
} 