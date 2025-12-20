import React, { useState, useCallback, useMemo, memo } from 'react';
import MultiLanguageEditor from './MultiLanguageEditor';
import { Note } from '../App';

interface Props {
  note: Note;
  visible: boolean;
  position: { x: number; y: number };
  size: { width: number; height: number };
  zIndex: number;
  theme?: 'dark' | 'light';
  fontSize?: number;
  onClose: () => void;
  onToggle: () => void;
  onContentChange: (content: string) => void;
  onUpdatePosition: (position: { x: number; y: number }) => void;
  onUpdateSize: (size: { width: number; height: number }) => void;
  onBringToFront: () => void;
  isMinimized: boolean;
  showAlert?: (options: {
    type?: 'info' | 'warning' | 'error' | 'success';
    message: string;
    onConfirm?: () => void;
    confirmText?: string;
  }) => void;
}

// 调整大小的方向类型
type ResizeDirection = 'se' | 'e' | 's' | 'w' | 'sw';

const FloatingSticky = memo(function FloatingSticky({ 
  note, 
  visible, 
  position: initialPosition,
  size: initialSize,
  zIndex,
  theme = 'dark',
  fontSize = 13,
  onClose, 
  onToggle, 
  onContentChange,
  onUpdatePosition,
  onUpdateSize,
  onBringToFront,
  isMinimized,
  showAlert
}: Props) {
  // 拖拽相关状态
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [position, setPosition] = useState(initialPosition);
  
  // 大小调整相关状态 - 升级版
  const [isResizing, setIsResizing] = useState(false);
  const [resizeStart, setResizeStart] = useState({ 
    x: 0, y: 0, width: 0, height: 0, startX: 0, startY: 0 
  });
  const [resizeDirection, setResizeDirection] = useState<ResizeDirection>('se');
  const [size, setSize] = useState(initialSize);
  
  // 悬停状态，用于显示调整大小句柄
  const [isHovered, setIsHovered] = useState(false);
  const [isActive, setIsActive] = useState(false);

  // 主题样式定义
  const themeStyles = {
    dark: {
      background: '#2b2b2b',
      titleBar: '#3c3f41',
      titleBarActive: '#4a90e2',
      border: '#515658',
      borderActive: '#4a90e2',
      text: '#a9b7c6',
      textActive: '#ffffff',
      buttonBg: 'transparent',
      buttonHover: 'rgba(255, 255, 255, 0.1)',
      closeButtonHover: 'rgba(255, 68, 68, 0.8)'
    },
    light: {
      background: '#ffffff',
      titleBar: '#f6f8fa',
      titleBarActive: '#0366d6',
      border: '#e1e4e8',
      borderActive: '#0366d6',
      text: '#24292e',
      textActive: '#ffffff',
      buttonBg: 'transparent',
      buttonHover: 'rgba(0, 0, 0, 0.05)',
      closeButtonHover: 'rgba(211, 58, 73, 0.8)'
    }
  };

  const currentTheme = themeStyles[theme];

  // 同步外部position变化 - 用于布局算法
  React.useEffect(() => {
    // 只在非拖拽/调整状态时才同步外部position
    if (!isDragging && !isResizing) {
      setPosition(initialPosition);
      setSize(initialSize);
    }
  }, [initialPosition, initialSize, isDragging, isResizing]);

  // 拖拽处理函数
  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    setIsDragging(true);
    setIsActive(true);
    onBringToFront();
    setDragStart({
      x: e.clientX - position.x,
      y: e.clientY - position.y
    });
  }, [position.x, position.y, onBringToFront]);

  const handleMouseMove = useCallback((e: MouseEvent) => {
    if (isDragging && !isResizing) {
      const newPosition = {
        x: Math.max(0, Math.min(window.innerWidth - size.width, e.clientX - dragStart.x)),
        y: Math.max(0, Math.min(window.innerHeight - size.height, e.clientY - dragStart.y))
      };
      setPosition(newPosition);
      onUpdatePosition(newPosition);
    } else if (isResizing) {
      const deltaX = e.clientX - resizeStart.x;
      const deltaY = e.clientY - resizeStart.y;
      
      let newSize = { ...resizeStart };
      let newPosition = { ...position };
      
      // 根据调整方向计算新的大小和位置
      switch (resizeDirection) {
        case 'se': // 右下角
          newSize.width = Math.max(200, resizeStart.width + deltaX);
          newSize.height = Math.max(150, resizeStart.height + deltaY);
          break;
        case 'e': // 右边
          newSize.width = Math.max(200, resizeStart.width + deltaX);
          break;
        case 's': // 下边
          newSize.height = Math.max(150, resizeStart.height + deltaY);
          break;
        case 'w': // 左边
          newSize.width = Math.max(200, resizeStart.width - deltaX);
          newPosition.x = Math.min(resizeStart.startX + deltaX, resizeStart.startX + resizeStart.width - 200);
          break;
        case 'sw': // 左下角
          newSize.width = Math.max(200, resizeStart.width - deltaX);
          newSize.height = Math.max(150, resizeStart.height + deltaY);
          newPosition.x = Math.min(resizeStart.startX + deltaX, resizeStart.startX + resizeStart.width - 200);
          break;
      }
      
      setSize({ width: newSize.width, height: newSize.height });
      if (newPosition.x !== position.x || newPosition.y !== position.y) {
        setPosition(newPosition);
        onUpdatePosition(newPosition);
      }
      onUpdateSize({ width: newSize.width, height: newSize.height });
    }
  }, [isDragging, isResizing, dragStart, resizeStart, resizeDirection, position, onUpdatePosition, onUpdateSize]);

  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
    setIsResizing(false);
    setIsActive(false);
  }, []);

  // 大小调整处理函数
  const handleResizeStart = useCallback((e: React.MouseEvent, direction: ResizeDirection) => {
    e.preventDefault();
    e.stopPropagation();
    setIsResizing(true);
    setResizeDirection(direction);
    setIsActive(true);
    onBringToFront();
    setResizeStart({
      x: e.clientX,
      y: e.clientY,
      width: size.width,
      height: size.height,
      startX: position.x,
      startY: position.y
    });
  }, [size, position, onBringToFront]);

  // 监听全局鼠标事件
  React.useEffect(() => {
    if (isDragging || isResizing) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      return () => {
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);
      };
    }
  }, [isDragging, isResizing, handleMouseMove, handleMouseUp]);

  // 点击时提升层级
  const handleClick = useCallback(() => {
    onBringToFront();
  }, [onBringToFront]);

  // 智能布局：避免重叠的位置建议 - 只在拖拽时启用
  const suggestedPosition = useMemo(() => {
    // 只在拖拽或调整大小时才进行边界检查
    if (!isDragging && !isResizing) {
      return position; // 不是拖拽状态时，保持原位置
    }
    
    const margin = 20;
    const rightEdge = window.innerWidth - size.width - margin;
    const bottomEdge = window.innerHeight - size.height - margin;
    
    return {
      x: Math.max(margin, Math.min(rightEdge, position.x)),
      y: Math.max(margin, Math.min(bottomEdge, position.y))
    };
  }, [position, size, isDragging, isResizing]);

  // 应用智能位置 - 只在拖拽时调整
  React.useEffect(() => {
    // 只在拖拽或调整大小时才应用边界检查
    if ((isDragging || isResizing) && (suggestedPosition.x !== position.x || suggestedPosition.y !== position.y)) {
      setPosition(suggestedPosition);
      onUpdatePosition(suggestedPosition);
    }
  }, [suggestedPosition, position, onUpdatePosition, isDragging, isResizing]);

  if (!visible) return null;

  return (
    <div 
      style={{
        position: 'fixed',
        top: position.y,
        left: position.x,
        width: size.width,
        height: isMinimized ? 40 : size.height,
        background: currentTheme.background,
        border: `2px solid ${isActive ? currentTheme.borderActive : currentTheme.border}`,
        borderRadius: '8px',
        boxShadow: isActive 
          ? '0 12px 32px rgba(74, 144, 226, 0.3), 0 4px 16px rgba(0, 0, 0, 0.6)' 
          : isHovered
          ? '0 8px 24px rgba(0, 0, 0, 0.7)'
          : '0 8px 24px rgba(0, 0, 0, 0.6)',
        zIndex: zIndex,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        transition: isDragging || isResizing ? 'none' : 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
        cursor: isDragging ? 'grabbing' : 'default',
        transform: isActive ? 'scale(1.02)' : 'scale(1)',
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)'
      }}
      onClick={handleClick}
      onMouseEnter={() => {
        setIsHovered(true);
      }}
      onMouseLeave={() => {
        setIsHovered(false);
      }}
    >
      {/* 浮动便签标题栏 */}
      <div 
        style={{
          background: isActive 
            ? `linear-gradient(135deg, ${currentTheme.titleBarActive} 0%, ${currentTheme.titleBarActive}dd 100%)`
            : theme === 'dark' 
              ? 'linear-gradient(135deg, #3c3f41 0%, #444749 100%)'
              : `linear-gradient(135deg, ${currentTheme.titleBar} 0%, #e9ecef 100%)`,
          padding: '8px 12px',
          borderBottom: isMinimized ? 'none' : `1px solid ${currentTheme.border}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          minHeight: '32px',
          cursor: isDragging ? 'grabbing' : 'grab',
          borderRadius: '6px 6px 0 0',
          userSelect: 'none',
          position: 'relative',
          transition: 'all 0.3s ease'
        }}
        onMouseDown={handleMouseDown}
      >
        {/* 发光效果 */}
        {isActive && (
          <div style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: theme === 'dark' 
              ? 'linear-gradient(135deg, rgba(74, 144, 226, 0.1) 0%, rgba(53, 122, 189, 0.1) 100%)'
              : 'linear-gradient(135deg, rgba(3, 102, 214, 0.1) 0%, rgba(3, 102, 214, 0.05) 100%)',
            borderRadius: '6px 6px 0 0',
            pointerEvents: 'none'
          }} />
        )}
        
        <div style={{
          fontSize: '12px',
          color: isActive ? currentTheme.textActive : currentTheme.text,
          fontWeight: '600',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
          flex: 1,
          marginRight: 8,
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          zIndex: 1
        }}>
          <span style={{
            fontSize: '14px',
            filter: isActive ? 'drop-shadow(0 0 4px rgba(255,255,255,0.3))' : 'none'
          }}>🏠</span>
          <span>{note.title}</span>
          {isActive && (
            <span style={{
              fontSize: '10px',
              background: 'rgba(255,255,255,0.2)',
              padding: '2px 6px',
              borderRadius: '10px',
              marginLeft: '4px'
            }}>
              ACTIVE
            </span>
          )}
        </div>
        
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: 4,
          zIndex: 1
        }}>
          {/* 大小指示器 */}
          {!isMinimized && (
            <div style={{
              fontSize: '10px',
              color: isActive ? 'rgba(255,255,255,0.7)' : 'rgba(169,183,198,0.5)',
              marginRight: '4px'
            }}>
              {size.width}×{size.height}
            </div>
          )}
          
          {/* 最小化/恢复按钮 */}
          <button
            style={{
              width: 20,
              height: 20,
              border: 'none',
              background: currentTheme.buttonBg,
              color: isActive ? currentTheme.textActive : currentTheme.text,
              cursor: 'pointer',
              borderRadius: 3,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 12,
              transition: 'all 0.2s ease',
              zIndex: 1
            }}
            onMouseOver={e => {
              e.currentTarget.style.background = currentTheme.buttonHover;
            }}
            onMouseOut={e => {
              e.currentTarget.style.background = currentTheme.buttonBg;
            }}
            onMouseDown={(e) => {
              e.stopPropagation(); // 阻止冒泡到标题栏
              e.preventDefault();
            }}
            onClick={(e) => {
              e.stopPropagation();
              onToggle();
            }}
            title={isMinimized ? 'Expand' : 'Minimize'}
          >
            {isMinimized ? '▲' : '▼'}
          </button>
          
          {/* 关闭按钮 */}
          <button
            style={{
              width: 20,
              height: 20,
              border: 'none',
              background: 'transparent',
              color: isActive ? currentTheme.textActive : currentTheme.text,
              cursor: 'pointer',
              borderRadius: 3,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 14,
              transition: 'all 0.2s ease',
              zIndex: 1
            }}
            onMouseOver={e => {
              e.currentTarget.style.background = currentTheme.closeButtonHover;
              e.currentTarget.style.color = currentTheme.textActive;
              e.currentTarget.style.transform = 'scale(1.1)';
            }}
            onMouseOut={e => {
              e.currentTarget.style.background = 'transparent';
              e.currentTarget.style.color = isActive ? currentTheme.textActive : currentTheme.text;
              e.currentTarget.style.transform = 'scale(1)';
            }}
            onMouseDown={(e) => {
              e.stopPropagation(); // 阻止冒泡到标题栏
              e.preventDefault();
            }}
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            title="Close floating sticky"
          >
            ×
          </button>
        </div>
      </div>
      
      {/* 浮动便签内容区域 */}
      {!isMinimized && (
        <div style={{
          flex: 1,
          background: currentTheme.background,
          overflow: 'hidden',
          minHeight: 0,
          position: 'relative'
        }}>
          
          {/* 编辑器 */}
          <div style={{
            padding: '0', // 去掉padding，消除空白间距
            height: '100%',
            display: 'flex',
            flexDirection: 'column'
          }}>
            <MultiLanguageEditor 
              key={note.id} // 确保每个便签有独立的编辑器实例和撤销历史
              value={note.content}
              onChange={onContentChange}
              isPopup={true}
              isSticky={true}
              theme={theme}
              fontSize={fontSize}
              autoDetectLanguage={true} // 启用自动语言检测
              showAlert={showAlert}
            />
          </div>
          
          {/* 调整大小句柄 */}
          {/* 右边 */}
          <div
            style={{
              position: 'absolute',
              top: 20,
              right: -2,
              width: 4,
              height: 'calc(100% - 40px)',
              cursor: 'ew-resize',
              background: 'transparent',
              zIndex: 9,
              pointerEvents: isHovered || isActive ? 'auto' : 'none' // 只在悬停时启用
            }}
            onMouseDown={(e) => handleResizeStart(e, 'e')}
            title="Horizontal resize"
          />
          
          {/* 下边 */}
          <div
            style={{
              position: 'absolute',
              bottom: -2,
              left: 4,
              right: 4,
              height: 4,
              cursor: 's-resize',
              zIndex: 9,
              pointerEvents: isHovered || isActive ? 'auto' : 'none' // 只在悬停时启用
            }}
            onMouseDown={(e) => handleResizeStart(e, 's')}
            title="Vertical resize"
          />
          
          {/* 左边 */}
          <div
            style={{
              position: 'absolute',
              left: -2,
              top: 4,
              bottom: 4,
              width: 4,
              cursor: 'w-resize',
              zIndex: 9,
              pointerEvents: isHovered || isActive ? 'auto' : 'none' // 只在悬停时启用
            }}
            onMouseDown={(e) => handleResizeStart(e, 'w')}
            title="Horizontal resize"
          />
          
          {/* 右下角 */}
          <div
            style={{
              position: 'absolute',
              bottom: -2,
              right: -2,
              width: 8,
              height: 8,
              cursor: 'se-resize',
              zIndex: 10,
              pointerEvents: isHovered || isActive ? 'auto' : 'none' // 只在悬停时启用
            }}
            onMouseDown={(e) => handleResizeStart(e, 'se')}
            title="Resize"
          />
          
          {/* 左下角 */}
          <div
            style={{
              position: 'absolute',
              bottom: -2,
              left: -2,
              width: 8,
              height: 8,
              cursor: 'sw-resize',
              zIndex: 10,
              pointerEvents: isHovered || isActive ? 'auto' : 'none' // 只在悬停时启用
            }}
            onMouseDown={(e) => handleResizeStart(e, 'sw')}
            title="Resize"
          />
        </div>
      )}
      
      {/* 性能监控指示器 (开发模式) */}
      {false && ( // 暂时禁用开发模式指示器
        <div style={{
          position: 'absolute',
          top: -5,
          left: -5,
          fontSize: '8px',
          background: '#ff4444',
          color: 'white',
          padding: '1px 3px',
          borderRadius: '2px',
          pointerEvents: 'none'
        }}>
          {isDragging ? 'DRAG' : isResizing ? 'RESIZE' : isActive ? 'ACTIVE' : 'IDLE'}
        </div>
      )}
    </div>
  );
});

export default FloatingSticky; 