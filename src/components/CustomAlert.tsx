import React from 'react';

interface Props {
  visible: boolean;
  title?: string;
  message: string;
  type?: 'info' | 'warning' | 'error' | 'success';
  onConfirm?: () => void;
  onCancel?: () => void;
  confirmText?: string;
  cancelText?: string;
}

export default function CustomAlert({
  visible,
  title,
  message,
  type = 'info',
  onConfirm,
  onCancel,
  confirmText = 'OK',
  cancelText = 'Cancel'
}: Props) {
  // 删除 visible 检查，让弹框始终渲染
  // if (!visible) return null;
  
  const getTypeConfig = () => {
    switch (type) {
      case 'warning':
        return {
          color: '#ff9500',
          backgroundColor: '#fff5e6',
          borderColor: '#ffcc80',
          icon: '!',
          title: 'Warning'
        };
      case 'error':
        return {
          color: '#ff3b30',
          backgroundColor: '#ffe6e6',
          borderColor: '#ffb3b3',
          icon: '✕',
          title: 'Error'
        };
      case 'success':
        return {
          color: '#34c759',
          backgroundColor: '#e6f7ea',
          borderColor: '#99d6a6',
          icon: '✓',
          title: 'Success'
        };
      default:
        return {
          color: '#007aff',
          backgroundColor: '#e6f3ff',
          borderColor: '#99ccff',
          icon: 'i',
          title: 'Info'
        };
    }
  };

  const typeConfig = getTypeConfig();

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: visible ? 'rgba(0, 0, 0, 0.3)' : 'rgba(0, 0, 0, 0)',
      display: visible ? 'flex' : 'none',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 99999,
      backdropFilter: visible ? 'blur(4px)' : 'none',
      WebkitBackdropFilter: visible ? 'blur(4px)' : 'none',
      transition: 'all 0.2s ease'
    }}
    onClick={(e) => {
      // 对于仅有确认按钮的弹框，点击背景可关闭
      if (!onCancel && onConfirm) {
        onConfirm();
      }
      e.stopPropagation();
    }}
    >
      <div style={{
        backgroundColor: '#ffffff',
        border: 'none',
        borderRadius: '16px',
        minWidth: '340px',
        maxWidth: '480px',
        maxHeight: '80vh',
        overflow: 'hidden',
        position: 'relative',
        boxShadow: `
          0 12px 32px rgba(0, 0, 0, 0.15),
          0 4px 16px rgba(0, 0, 0, 0.1),
          0 0 0 1px rgba(0, 0, 0, 0.05)
        `,
        fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
        opacity: visible ? 1 : 0,
        transform: visible ? 'scale(1) translateY(0)' : 'scale(0.96) translateY(-8px)',
        transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)'
      }}
      onClick={(e) => {
        // 阻止弹框内容点击事件冒泡到背景
        e.stopPropagation();
      }}
      >
        {/* 关闭按钮 */}
        <button
          style={{
            position: 'absolute',
            top: '16px',
            right: '16px',
            width: '28px',
            height: '28px',
            border: 'none',
            background: 'transparent',
            color: '#999',
            cursor: 'pointer',
            borderRadius: '50%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '18px',
            lineHeight: '1',
            transition: 'all 0.2s ease',
            zIndex: 1,
            fontFamily: 'Arial, sans-serif',
            fontWeight: 'normal'
          }}
          onMouseOver={e => {
            e.currentTarget.style.backgroundColor = '#f5f5f5';
            e.currentTarget.style.color = '#666';
          }}
          onMouseOut={e => {
            e.currentTarget.style.backgroundColor = 'transparent';
            e.currentTarget.style.color = '#999';
          }}
          onClick={onConfirm}
        >
          ×
        </button>

        {/* 主内容区域 */}
        <div style={{
          padding: onCancel ? '24px 20px 20px 20px' : '24px 20px 32px 20px', // 没有按钮时增加底部间距
          display: 'flex',
          alignItems: 'flex-start',
          gap: '12px'
        }}>
          {/* 左侧圆形图标 */}
          <div style={{
            width: '20px',
            height: '20px',
            borderRadius: '50%',
            backgroundColor: typeConfig.color,
            color: '#fff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '12px',
            fontWeight: '600',
            flexShrink: 0,
            boxShadow: `0 1px 4px ${typeConfig.color}30`
          }}>
            {typeConfig.icon}
          </div>

          {/* 右侧内容 */}
          <div style={{ flex: 1, paddingTop: '0px' }}>
            {/* 标题 */}
            <div style={{
              fontSize: '16px',
              fontWeight: '600',
              color: '#1d1d1f',
              marginBottom: '8px',
              lineHeight: '1.3'
            }}>
              {title || typeConfig.title}
            </div>

            {/* 消息内容 */}
            <div 
              className="notification-content"
              style={{
                fontSize: '14px',
                color: '#666',
                lineHeight: '1.5',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word'
              }}
            >
              {message}
            </div>
          </div>
        </div>
        
        {/* 按钮区域 - 仅在有取消按钮时显示 */}
        {onCancel && (
          <div style={{
            padding: '0 20px 24px 52px', // 左侧对齐内容文字 (20px + 20px + 12px)
            display: 'flex',
            justifyContent: 'flex-start',
            gap: '12px'
          }}>
            <button
              style={{
                padding: '10px 20px',
                fontSize: '14px',
                borderRadius: '8px',
                border: '1px solid #e1e1e1',
                background: '#fff',
                color: '#666',
                cursor: 'pointer',
                fontFamily: 'inherit',
                fontWeight: '500',
                transition: 'all 0.15s ease',
                minWidth: '80px'
              }}
              onMouseOver={e => {
                e.currentTarget.style.background = '#f8f8f8';
                e.currentTarget.style.borderColor = '#d1d1d1';
              }}
              onMouseOut={e => {
                e.currentTarget.style.background = '#fff';
                e.currentTarget.style.borderColor = '#e1e1e1';
              }}
              onClick={onCancel}
            >
              {cancelText}
            </button>
            
            <button
              style={{
                padding: '10px 20px',
                fontSize: '14px',
                borderRadius: '8px',
                border: 'none',
                background: typeConfig.color,
                color: '#fff',
                cursor: 'pointer',
                fontFamily: 'inherit',
                fontWeight: '600',
                transition: 'all 0.15s ease',
                minWidth: '80px',
                boxShadow: `0 2px 8px ${typeConfig.color}25`
              }}
              onMouseOver={e => {
                e.currentTarget.style.transform = 'translateY(-1px)';
                e.currentTarget.style.boxShadow = `0 4px 12px ${typeConfig.color}35`;
              }}
              onMouseOut={e => {
                e.currentTarget.style.transform = 'translateY(0)';
                e.currentTarget.style.boxShadow = `0 2px 8px ${typeConfig.color}25`;
              }}
              onClick={(e) => {
                e.stopPropagation();
                if (onConfirm && typeof onConfirm === 'function') {
                  try {
                    onConfirm();
                  } catch (error) {
                    // 静默处理错误
                  }
                } else {
                    // 静默处理无效的onConfirm
                  }
                }}
              autoFocus
            >
              {confirmText}
            </button>
          </div>
        )}
      </div>
      
      {/* CSS 样式 */}
      <style>
        {`
          /* 现代化弹出动画 */
          @keyframes notificationSlideIn {
            0% {
              opacity: 0;
              transform: scale(0.96) translateY(-8px);
            }
            100% {
              opacity: 1;
              transform: scale(1) translateY(0);
            }
          }
          
          @keyframes notificationSlideOut {
            0% {
              opacity: 1;
              transform: scale(1) translateY(0);
            }
            100% {
              opacity: 0;
              transform: scale(0.96) translateY(-8px);
            }
          }
          
          /* 确保按钮悬停效果平滑 */
          button {
            outline: none !important;
          }
          
          /* 确保文字选择不被意外触发 */
          .notification-content {
            user-select: text;
            -webkit-user-select: text;
          }
        `}
      </style>
    </div>
  );
} 