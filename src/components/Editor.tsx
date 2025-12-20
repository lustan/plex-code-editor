import React from 'react';
import MultiLanguageEditor from './MultiLanguageEditor';

interface Props {
  value: string;
  onChange: (value: string) => void;
  isPopup?: boolean;
  theme?: 'dark' | 'light';
  fontSize?: number;
  showAlert?: (options: {
    type?: 'info' | 'warning' | 'error' | 'success';
    message: string;
    onConfirm?: () => void;
    confirmText?: string;
  }) => void;
}

export default function Editor({ value, onChange, isPopup = false, theme = 'dark', fontSize = 13, showAlert }: Props) {
  return (
    <div style={{ height: '100%', width: '100%', display: 'flex', flexDirection: 'column' }}>
      <MultiLanguageEditor 
        value={value} 
        onChange={onChange} 
        isPopup={isPopup} 
        theme={theme}
        fontSize={fontSize}
        autoDetectLanguage={true}
        showAlert={showAlert}
      />
    </div>
  );
} 