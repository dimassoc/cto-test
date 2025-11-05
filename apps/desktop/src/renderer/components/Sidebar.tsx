import React from 'react';
import './Sidebar.css';

interface SidebarProps {
  selectedFolder: string;
  onFolderSelect: (folderId: string) => void;
  language: string;
}

const Sidebar: React.FC<SidebarProps> = ({
  selectedFolder,
  onFolderSelect,
  language,
}) => {
  const folders = [
    { id: 'all', label: language === 'zh-CN' ? '所有笔记' : 'All Notes' },
    { id: 'notes', label: language === 'zh-CN' ? '笔记' : 'Notes' },
    { id: 'notebooks', label: language === 'zh-CN' ? '笔记本' : 'Notebooks' },
    { id: 'tags', label: language === 'zh-CN' ? '标签' : 'Tags' },
    { id: 'trash', label: language === 'zh-CN' ? '垃圾箱' : 'Trash' },
  ];

  return (
    <div className="sidebar">
      <div className="sidebar-header">
        <h2>{language === 'zh-CN' ? '我的笔记' : 'My Notes'}</h2>
      </div>
      <div className="sidebar-content">
        <div className="folder-list">
          {folders.map(folder => (
            <div
              key={folder.id}
              className={`folder-item ${selectedFolder === folder.id ? 'active' : ''}`}
              onClick={() => onFolderSelect(folder.id)}
            >
              <span className="folder-icon">
                {folder.id === 'all' && '📚'}
                {folder.id === 'notes' && '📝'}
                {folder.id === 'notebooks' && '📁'}
                {folder.id === 'tags' && '🏷️'}
                {folder.id === 'trash' && '🗑️'}
              </span>
              <span className="folder-label">{folder.label}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="sidebar-footer">
        <button className="new-note-btn">
          {language === 'zh-CN' ? '新建笔记' : 'New Note'}
        </button>
      </div>
    </div>
  );
};

export default Sidebar;
