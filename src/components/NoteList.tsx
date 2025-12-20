import React, { useState } from 'react';
import { Note } from '../App';

interface Props {
  notes: Note[];
  activeId?: string;
  theme?: 'dark' | 'light';
  onAdd: () => void;
  onDelete: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onSelect: (id: string) => void;
  onReorder?: (fromIndex: number, toIndex: number) => void; // 新增：拖拽排序回调
  isPopup?: boolean;
  style?: React.CSSProperties;
  onOpenFloatingSticky?: (id: string, position?: { x: number; y: number }) => void; // 浮动便签打开回调，支持指定位置
}

export default function NoteList({ notes, activeId, theme = 'dark', onAdd, onDelete, onRename, onSelect, onReorder, isPopup = false, style, onOpenFloatingSticky }: Props) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [hoveredId, setHoveredId] = useState<string | null>(null); // 新增：跟踪悬停状态
  
  // 主题样式定义
  const themeStyles = {
    dark: {
      text: '#a9b7c6',
      textSecondary: '#808080',
      activeBackground: '#214283',
      hoverBackground: '#323232',
      buttonBg: 'transparent',
      buttonHover: 'rgba(255, 255, 255, 0.1)',
      buttonDelete: '#ff4444',
      buttonAdd: '#629755',
      border: '#515658'
    },
    light: {
      text: '#24292e',
      textSecondary: '#6a737d',
      activeBackground: '#0366d6',
      hoverBackground: '#f6f8fa',
      buttonBg: 'transparent',
      buttonHover: 'rgba(0, 0, 0, 0.05)',
      buttonDelete: '#d73a49',
      buttonAdd: '#28a745',
      border: '#e1e4e8'
    }
  };

  const currentTheme = themeStyles[theme];

  // 拖拽状态
  const [isDragging, setIsDragging] = useState(false);
  const [dragStartPos, setDragStartPos] = useState({ x: 0, y: 0 });
  const [dragCurrentPos, setDragCurrentPos] = useState({ x: 0, y: 0 });
  const [dragNoteId, setDragNoteId] = useState<string | null>(null);
  const [dragType, setDragType] = useState<'sticky' | 'reorder'>('sticky'); // 新增：拖拽类型
  const [dragInsertIndex, setDragInsertIndex] = useState<number>(-1); // 新增：拖拽插入位置

  // IDEA 样式参数
  const sidebarWidth = isPopup ? 120 : 220;
  const headerPadding = isPopup ? '12px 16px' : '16px 20px';
  const titleFontSize = isPopup ? 13 : 14;
  const buttonSize = isPopup ? 24 : 28;
  const buttonFontSize = isPopup ? 14 : 16;
  const itemPadding = isPopup ? '8px 12px' : '10px 16px';
  const itemMargin = isPopup ? '2px 8px' : '2px 12px';
  const itemFontSize = isPopup ? 12 : 13;

  // 拖拽处理函数
  const handleDragStart = React.useCallback((e: React.MouseEvent, noteId: string) => {
    // 只有在不是编辑状态时才允许拖拽，popup模式也支持排序
    if (editingId) return;
    
    e.preventDefault();
    e.stopPropagation();
    
    // 清除任何现有的文本选择
    if (window.getSelection) {
      const selection = window.getSelection();
      if (selection) {
        selection.removeAllRanges();
      }
    }
    
    // 设置拖拽准备状态，但还不是真正拖拽
    setDragNoteId(noteId);
    setDragStartPos({ x: e.clientX, y: e.clientY });
    setDragCurrentPos({ x: e.clientX, y: e.clientY });
    
    // 不立即设置为拖拽状态，等鼠标移动时再判断
  }, [editingId]);

  const handleDragMove = React.useCallback((e: MouseEvent) => {
    if (!dragNoteId) return;
    
    // 防止拖拽过程中的文本选择
    e.preventDefault();
    
    const deltaX = e.clientX - dragStartPos.x;
    const deltaY = e.clientY - dragStartPos.y;
    const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY);
    
    // 只有移动距离大于5px时才开始真正的拖拽
    if (!isDragging && distance > 5) {
      setIsDragging(true);
      
      // 默认设置为排序模式，使用强制的手掌光标
      setDragType('reorder');
      // 使用多种方式确保手掌光标生效
      document.body.style.cursor = 'grabbing';
      document.body.style.setProperty('cursor', 'grabbing', 'important');
      document.documentElement.style.cursor = 'grabbing';
      
      // 再次清除文本选择
      if (window.getSelection) {
        const selection = window.getSelection();
        if (selection) {
          selection.removeAllRanges();
        }
      }
    }
    
    if (isDragging) {
      setDragCurrentPos({ x: e.clientX, y: e.clientY });
      
      // 动态判断拖拽类型：根据当前鼠标位置决定
      if (!isPopup && onOpenFloatingSticky) {
        // 获取笔记列表容器的位置信息
        const noteListElement = document.querySelector('.notelist-scrollbar');
        if (noteListElement) {
          const listRect = noteListElement.getBoundingClientRect();
          const isInListArea = (
            e.clientX >= listRect.left && 
            e.clientX <= listRect.right && 
            e.clientY >= listRect.top && 
            e.clientY <= listRect.bottom
          );
          
          if (!isInListArea && dragType !== 'sticky') {
            // 在列表区域外，切换到浮动便签模式
            setDragType('sticky');
            // 不重复设置光标，避免闪烁
            setDragInsertIndex(-1); // 清除插入位置
          } else if (isInListArea && dragType !== 'reorder') {
            // 在列表区域内，切换到排序模式
            setDragType('reorder');
            // 不重复设置光标，避免闪烁
          }
          
          // 如果是排序模式，计算插入位置
          if (isInListArea && dragType === 'reorder') {
            const scrollTop = noteListElement.scrollTop;
            const relativeY = e.clientY - listRect.top + scrollTop;
            const itemHeight = (isPopup ? 32 : 36) + 4; // 高度 + margin
            const headerHeight = isPopup ? 44 : 52;
            const listY = Math.max(0, relativeY - headerHeight);
            
            let insertIndex = Math.floor(listY / itemHeight);
            // 如果鼠标在item的下半部分，插入到下一个位置
            const itemOffset = listY % itemHeight;
            if (itemOffset > itemHeight / 2) {
              insertIndex += 1;
            }
            
            insertIndex = Math.max(0, Math.min(notes.length, insertIndex));
            setDragInsertIndex(insertIndex);
            
          }
        }
      } else if (isPopup || !onOpenFloatingSticky) {
        // popup模式或没有浮动便签功能，只支持排序
        if (dragType !== 'reorder') {
          setDragType('reorder');
          // 不重复设置光标，避免闪烁
        }
        
        // 计算排序插入位置
        const noteListElement = document.querySelector('.notelist-scrollbar');
        if (noteListElement) {
          const listRect = noteListElement.getBoundingClientRect();
          const scrollTop = noteListElement.scrollTop;
          const relativeY = e.clientY - listRect.top + scrollTop;
          const itemHeight = (isPopup ? 32 : 36) + 4;
          const headerHeight = isPopup ? 44 : 52;
          const listY = Math.max(0, relativeY - headerHeight);
          
          let insertIndex = Math.floor(listY / itemHeight);
          const itemOffset = listY % itemHeight;
          if (itemOffset > itemHeight / 2) {
            insertIndex += 1;
          }
          
          insertIndex = Math.max(0, Math.min(notes.length, insertIndex));
          setDragInsertIndex(insertIndex);
        }
      }
      
      // 持续清除任何新的文本选择
      if (window.getSelection) {
        const selection = window.getSelection();
        if (selection && selection.rangeCount > 0) {
          selection.removeAllRanges();
        }
      }
    }
  }, [dragNoteId, isDragging, dragStartPos, dragType, isPopup, onOpenFloatingSticky, notes.length]);

  const handleDragEnd = React.useCallback((e: MouseEvent) => {
    if (!dragNoteId) return;
    
    // 重置鼠标样式
    document.body.style.cursor = '';
    document.body.style.removeProperty('cursor');
    document.documentElement.style.cursor = '';
    
    if (isDragging) {
      if (dragType === 'sticky' && !isPopup && onOpenFloatingSticky) {
        // 创建浮动便签
        const targetX = Math.max(20, Math.min(window.innerWidth - 370, e.clientX - 175));
        const targetY = Math.max(20, Math.min(window.innerHeight - 400, e.clientY - 50));
        onOpenFloatingSticky(dragNoteId, { x: targetX, y: targetY });
      } else if (dragType === 'reorder' && onReorder && dragInsertIndex >= 0) {
        // 处理排序 - 使用预计算的插入位置
        const fromIndex = notes.findIndex(note => note.id === dragNoteId);
        if (fromIndex !== -1) {
          let toIndex = dragInsertIndex;
          
          // 如果插入位置在被拖拽元素之后，需要调整索引
          if (toIndex > fromIndex) {
            toIndex -= 1;
          }
          
          if (fromIndex !== toIndex) {
            onReorder(fromIndex, toIndex);
          }
        }
      }
    } else if (dragNoteId) {
      // 如果没有发生拖拽，执行正常的选中操作
      onSelect(dragNoteId);
    }
    
    // 重置状态
    setIsDragging(false);
    setDragNoteId(null);
    setDragType('sticky');
    setDragInsertIndex(-1);
  }, [dragNoteId, isDragging, dragType, dragInsertIndex, isPopup, onOpenFloatingSticky, onReorder, onSelect, notes]);

  // 监听全局鼠标事件
  React.useEffect(() => {
    if (dragNoteId) {
      document.addEventListener('mousemove', handleDragMove);
      document.addEventListener('mouseup', handleDragEnd);
      return () => {
        document.removeEventListener('mousemove', handleDragMove);
        document.removeEventListener('mouseup', handleDragEnd);
      };
    }
  }, [dragNoteId, isDragging, dragStartPos, dragType, dragInsertIndex, notes, onOpenFloatingSticky, onReorder, onSelect, isPopup]);

  return (
    <div style={{ 
      width: sidebarWidth, 
      minWidth: sidebarWidth, 
      maxWidth: sidebarWidth, 
      background: '#3c3f41', // IDEA 侧边栏背景
      borderRight: '1px solid #3c3f41', 
      height: '100%', 
      display: 'flex', 
      flexDirection: 'column',
      overflow: 'hidden', // 防止外部滚动条
      userSelect: 'none', // 防止文本被选中
      ...style 
    }}>
      {/* IDEA 样式头部 */}
      <div style={{ 
        display: 'flex', 
        alignItems: 'center', 
        justifyContent: 'center', // 居中对齐
        padding: isPopup ? '10px 16px' : '12px 20px', 
        background: '#3c3f41',
        flexShrink: 0,
        position: 'relative', // 为分割线定位做准备
        height: isPopup ? '36px' : '40px', // 与右侧标题栏高度保持一致
        boxSizing: 'border-box' // 确保padding包含在高度内
      }}>
        {/* 分割线延伸到容器边缘并跨越边界 */}
        <div style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: '-1px', // 延伸1px到右边界之外，覆盖borderRight
          height: '1px',
          background: '#515658'
        }}></div>
        
        <button
          style={{ 
            width: `calc(100% - ${isPopup ? '8px' : '12px'})`, // 更宽一点，减少边距
            padding: isPopup ? '4px 10px' : '6px 12px', // popup模式下进一步减少padding
            display: 'flex', 
            alignItems: 'center', 
            justifyContent: 'center', 
            borderRadius: 4, 
            background: '#629755', // 绿色底色，匹配JSON值颜色
            border: 'none', 
            color: 'white', 
            fontSize: isPopup ? 10 : 11, // popup模式下进一步减少字体
            cursor: 'pointer', 
            transition: 'all 0.2s ease',
            fontWeight: 500, // 与打开按钮一致
            gap: isPopup ? 3 : 4,
            boxSizing: 'border-box',
            lineHeight: '1.2' // 与打开按钮一致
          }}
          onMouseOver={e => {
            e.currentTarget.style.background = '#73a866'; // 悬停时更亮的绿色
          }}
          onMouseOut={e => {
            e.currentTarget.style.background = '#629755'; // 恢复原绿色
          }}
          onClick={onAdd}
          title="Create new note"
        >
          <span style={{
            fontSize: 14,
            fontWeight: 'bold',
            lineHeight: 1
          }}>✚</span>
          <span>New</span>
        </button>
      </div>
      
      {/* IDEA 样式笔记列表 - 优化内部滚动 */}
      <div style={{ 
        flex: 1, 
        overflowY: 'auto', 
        overflowX: 'hidden',
        padding: isPopup ? '4px 0' : '8px 0',
        background: '#3c3f41',
        minHeight: 0, // 重要：允许flex收缩
        // IDEA 样式滚动条 - 内部滚动
        scrollbarWidth: 'thin',
        scrollbarColor: '#515658 #3c3f41'
      }} 
      // 自定义滚动条样式
      className="notelist-scrollbar"
      >
        <style>
          {`
            .notelist-scrollbar::-webkit-scrollbar {
              width: ${isPopup ? '4px' : '6px'};
            }
            .notelist-scrollbar::-webkit-scrollbar-track {
              background: #3c3f41;
              border-radius: 0;
            }
            .notelist-scrollbar::-webkit-scrollbar-thumb {
              background: #515658;
              border-radius: ${isPopup ? '2px' : '3px'};
              border: none;
            }
            .notelist-scrollbar::-webkit-scrollbar-thumb:hover {
              background: #626466;
            }
          `}
        </style>
        {notes.map((note, index) => {
          const isHovered = hoveredId === note.id;
          const isEditing = editingId === note.id;
          const isDraggedItem = dragNoteId === note.id && isDragging;
          
          return (
            <React.Fragment key={note.id}>
              {/* 插入位置指示器 - 在当前item之前 */}
              {isDragging && dragType === 'reorder' && dragInsertIndex === index && (
                <div style={{
                  height: 3,
                  background: 'linear-gradient(90deg, #4a90e2, #66a3ff)',
                  margin: `2px ${isPopup ? '8px' : '12px'}`,
                  borderRadius: 2,
                  boxShadow: '0 0 8px rgba(74, 144, 226, 0.5)',
                  animation: 'insertIndicator 0.8s ease-in-out infinite alternate',
                  position: 'relative',
                  overflow: 'hidden'
                }}>
                  <div style={{
                    position: 'absolute',
                    top: 0,
                    left: '-100%',
                    width: '100%',
                    height: '100%',
                    background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.3), transparent)',
                    animation: 'shimmer 1.5s ease-in-out infinite'
                  }} />
                </div>
              )}
              
              <div
                style={{
                  display: 'flex', 
                  alignItems: 'center', 
                  margin: itemMargin, 
                  padding: isEditing ? '0' : itemPadding, // 编辑时去掉padding，给输入框更多空间
                  borderRadius: 4, 
                  cursor: 'pointer', 
                  fontSize: itemFontSize, 
                  fontWeight: 400,
                  background: activeId === note.id 
                    ? '#4a90e2' // IDEA 选中背景
                    : 'transparent',
                  color: activeId === note.id ? '#fff' : '#a9b7c6', // IDEA 文字色
                  transition: 'all 0.2s ease',
                  border: 'none',
                  position: 'relative',
                  minHeight: itemPadding === '8px 12px' ? 32 : 36, // 确保有足够高度
                  opacity: isDraggedItem ? 0.5 : 1, // 被拖拽的项目半透明
                  transform: isDraggedItem ? 'scale(0.98)' : 'scale(1)' // 被拖拽的项目略微缩小
                }}
                onMouseOver={e => { 
                  if (!isEditing) { // 编辑时不处理hover
                    setHoveredId(note.id);
                    if (activeId !== note.id) {
                      e.currentTarget.style.background = '#515658'; // IDEA 悬停色
                    }
                  }
                }}
                onMouseOut={e => { 
                  if (!isEditing) { // 编辑时不处理hover
                    setHoveredId(null);
                    if (activeId !== note.id) {
                      e.currentTarget.style.background = 'transparent';
                    }
                  }
                }}
                onClick={() => {
                  // 在所有模式下，如果不是编辑状态就可以点击选中
                  // 实际的点击选中逻辑由拖拽结束时处理（如果没有发生拖拽）
                  if (!isEditing) {
                    // 这里不做任何操作，让拖拽结束时处理选中逻辑
                  }
                }}
              >
              {/* IDEA 样式活跃指示器 - 只在非编辑模式显示 */}
              {activeId === note.id && !isEditing && (
                <div style={{
                  position: 'absolute',
                  left: 0,
                  top: 0,
                  bottom: 0,
                  width: 3,
                  background: '#6897bb', // IDEA 蓝色指示器
                  borderRadius: '0 2px 2px 0'
                }}></div>
              )}
              
              {isEditing ? (
                // 编辑模式 - 输入框占满整个容器
                <input
                  style={{ 
                    width: '100%',
                    background: '#2b2b2b', // IDEA 输入框背景
                    border: '1px solid #4a90e2', 
                    color: '#a9b7c6', 
                    padding: itemPadding, // 使用与item相同的padding
                    borderRadius: 4, 
                    fontSize: itemFontSize,
                    fontWeight: 400,
                    outline: 'none',
                    fontFamily: 'inherit',
                    boxSizing: 'border-box',
                    lineHeight: '1.4',
                    margin: 0
                  }}
                  value={editTitle}
                  autoFocus
                  onChange={e => setEditTitle(e.target.value)}
                  onBlur={() => { 
                    onRename(note.id, editTitle.trim() || 'Untitled'); 
                    setEditingId(null); 
                  }}
                  onKeyDown={e => { 
                    if (e.key === 'Enter') { 
                      onRename(note.id, editTitle.trim() || 'Untitled'); 
                      setEditingId(null); 
                    } else if (e.key === 'Escape') {
                      // 取消编辑，恢复原标题
                      setEditingId(null);
                    }
                  }}
                  placeholder="Enter title..."
                />
              ) : (
                // 显示模式
                <>
                  {/* 标题区域 - 支持双击重命名和拖拽创建浮动便签 */}
                  <div 
                    style={{
                      flex: 1,
                      paddingLeft: 0, // 统一左对齐，不因选中状态改变位置
                      paddingRight: isPopup ? 16 : (onOpenFloatingSticky ? 24 : 20), // 减少预留空间，给标题更多显示区域
                      overflow: 'hidden',
                      position: 'relative',
                      cursor: 'pointer', // 悬停时使用普通指针
                      userSelect: 'none' // 防止文本被选中
                    }}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      setEditingId(note.id);
                      setEditTitle(note.title);
                    }}
                    onMouseDown={(e) => {
                      // 支持所有模式的拖拽（editor模式支持浮动便签+排序，popup模式支持排序）
                      if (e.button === 0 && !editingId) {
                        handleDragStart(e, note.id);
                      }
                    }}
                    title={
                      (!isPopup && onOpenFloatingSticky) 
                        ? `Double-click to edit, hold and drag to create floating sticky: ${note.title}` 
                        : `Double-click to edit: ${note.title}`
                    }
                  >
                    {/* 多行标题显示 */}
                    <div style={{
                      lineHeight: '1.3',
                      wordBreak: 'break-word',
                      maxHeight: isPopup ? '2.6em' : '3.9em', // 允许2-3行显示
                      overflow: 'hidden',
                      display: '-webkit-box',
                      WebkitLineClamp: isPopup ? 2 : 3,
                      WebkitBoxOrient: 'vertical',
                      userSelect: 'none' // 防止文本被选中
                    }}>
                      {note.title}
                    </div>
                  </div>
                  
                  {/* 删除按钮 - 悬停时显示在最右侧 */}
                  {isHovered && (
                    <div style={{
                      position: 'absolute',
                      right: isPopup ? 4 : 8, // popup模式下减少右边距
                      top: '50%',
                      transform: 'translateY(-50%)',
                      display: 'flex',
                      alignItems: 'center',
                      borderRadius: 4,
                      padding: '2px 4px',
                      zIndex: 10,
                      gap: isPopup ? 2 : 4 // popup模式下减少间距
                    }}>
                      {/* 浮动便签按钮 - 只在editor页面显示 */}
                      {onOpenFloatingSticky && (
                        <button
                          style={{
                            width: 20,
                            height: 20,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            borderRadius: 3,
                            background: 'transparent',
                            border: 'none',
                            color: '#ff9800', // 橙色，区分其他按钮
                            fontSize: 11,
                            fontWeight: 'bold',
                            cursor: 'pointer',
                            transition: 'all 0.2s ease',
                            fontFamily: 'Arial, sans-serif'
                          }}
                          onMouseOver={e => {
                            e.currentTarget.style.background = 'rgba(255, 152, 0, 0.2)';
                            e.currentTarget.style.color = '#ffb74d';
                          }}
                          onMouseOut={e => {
                            e.currentTarget.style.background = 'transparent';
                            e.currentTarget.style.color = '#ff9800';
                          }}
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenFloatingSticky(note.id);
                          }}
                          title="Floating sticky (display in editor)"
                        >
                          🏠
                        </button>
                      )}
                      
                      {/* 删除按钮 */}
                      <button
                        style={{
                          width: isPopup ? 16 : 20, // popup模式下更小
                          height: isPopup ? 16 : 20, // popup模式下更小
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          borderRadius: 3,
                          background: 'transparent',
                          border: 'none',
                          color: '#ff4444', // 更鲜艳的红色
                          fontSize: isPopup ? 12 : 14, // popup模式下更小字体
                          fontWeight: 'bold', // 加粗显示
                          cursor: 'pointer',
                          transition: 'all 0.2s ease',
                          fontFamily: 'Arial, sans-serif' // 确保X显示清晰
                        }}
                        onMouseOver={e => {
                          e.currentTarget.style.background = 'rgba(255, 68, 68, 0.2)';
                          e.currentTarget.style.color = '#ff2222'; // 悬停时更深的红色
                        }}
                        onMouseOut={e => {
                          e.currentTarget.style.background = 'transparent';
                          e.currentTarget.style.color = '#ff4444'; // 恢复原色
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          onDelete(note.id);
                        }}
                        title="Delete"
                      >
                        ×
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </React.Fragment>
        );
      })}
        
        {/* 插入位置指示器 - 在列表末尾 */}
        {isDragging && dragType === 'reorder' && dragInsertIndex === notes.length && (
          <div style={{
            height: 3,
            background: 'linear-gradient(90deg, #4a90e2, #66a3ff)',
            margin: `2px ${isPopup ? '8px' : '12px'}`,
            borderRadius: 2,
            boxShadow: '0 0 8px rgba(74, 144, 226, 0.5)',
            animation: 'insertIndicator 0.8s ease-in-out infinite alternate',
            position: 'relative',
            overflow: 'hidden'
          }}>
            <div style={{
              position: 'absolute',
              top: 0,
              left: '-100%',
              width: '100%',
              height: '100%',
              background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.3), transparent)',
              animation: 'shimmer 1.5s ease-in-out infinite'
            }} />
          </div>
        )}
        
        {/* IDEA 样式空状态 */}
        {notes.length === 0 && (
          <div style={{
            padding: isPopup ? '20px 16px' : '32px 20px',
            textAlign: 'center',
            color: '#808080', // IDEA 灰色
            fontSize: isPopup ? 11 : 12
          }}>
            <div style={{ marginBottom: 8 }}>No notes yet</div>
            <div style={{ fontSize: isPopup ? 10 : 11 }}>
              Click "+" to create your first note
            </div>
          </div>
        )}
        
        {/* CSS 动画定义 */}
        <style>
          {`
            @keyframes insertIndicator {
              0% { opacity: 0.6; transform: scaleY(0.8); }
              100% { opacity: 1; transform: scaleY(1.2); }
            }
            
            @keyframes shimmer {
              0% { left: -100%; }
              100% { left: 100%; }
            }
          `}
        </style>
      </div>
      
      {/* 拖拽时的视觉反馈 */}
      {isDragging && dragNoteId && (
        <div
          style={{
            position: 'fixed',
            left: Math.min(dragCurrentPos.x - 10, window.innerWidth - 320), // 更贴近鼠标位置
            top: Math.max(10, Math.min(dragCurrentPos.y - 10, window.innerHeight - 60)), // 更准确的垂直对齐
            width: 300,
            height: 40,
            background: dragType === 'sticky' 
              ? 'rgba(74, 144, 226, 0.9)' 
              : 'rgba(98, 151, 85, 0.9)',
            color: 'white',
            borderRadius: 8,
            padding: '8px 12px',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            boxShadow: dragType === 'sticky' 
              ? '0 8px 24px rgba(74, 144, 226, 0.4)'
              : '0 8px 24px rgba(98, 151, 85, 0.4)',
            zIndex: 10000,
            pointerEvents: 'none',
            backdropFilter: 'blur(8px)',
            WebkitBackdropFilter: 'blur(8px)',
            fontSize: 12,
            fontWeight: 500,
            transform: 'translateZ(0)', // 启用硬件加速
            willChange: 'transform' // 优化动画性能
          }}
        >
          <span style={{ fontSize: 16 }}>
            {dragType === 'sticky' ? '🏠' : '↕️'}
          </span>
          <span>
            {dragType === 'sticky' 
              ? 'Drag to editor area to create floating sticky' 
              : 'Drag to target position to reorder'}
          </span>
          <div style={{
            marginLeft: 'auto',
            fontSize: 10,
            opacity: 0.8,
            maxWidth: 80,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap'
          }}>
            {notes.find(n => n.id === dragNoteId)?.title}
          </div>
        </div>
      )}
    </div>
  );
} 