import React from 'react';
import './NoteList.css';

interface NoteListProps {
  selectedFolder: string;
  selectedNote: string | null;
  onNoteSelect: (noteId: string) => void;
  language: string;
}

const NoteList: React.FC<NoteListProps> = ({
  selectedFolder,
  selectedNote,
  onNoteSelect,
  language,
}) => {
  // Mock data for demonstration
  const mockNotes = [
    {
      id: '1',
      title: language === 'zh-CN' ? '欢迎使用笔记应用' : 'Welcome to Notes App',
      preview:
        language === 'zh-CN'
          ? '这是一个示例笔记，展示了应用的基本功能...'
          : 'This is a sample note showing the basic features...',
      updatedAt: new Date().toLocaleDateString(),
    },
    {
      id: '2',
      title: language === 'zh-CN' ? '项目计划' : 'Project Plan',
      preview:
        language === 'zh-CN'
          ? '本周需要完成的任务列表...'
          : 'Task list for this week...',
      updatedAt: new Date(Date.now() - 86400000).toLocaleDateString(),
    },
    {
      id: '3',
      title: language === 'zh-CN' ? '会议记录' : 'Meeting Notes',
      preview:
        language === 'zh-CN'
          ? '今天团队会议的主要内容...'
          : 'Main points from today team meeting...',
      updatedAt: new Date(Date.now() - 172800000).toLocaleDateString(),
    },
  ];

  return (
    <div className="note-list">
      <div className="note-list-header">
        <h3>
          {selectedFolder === 'all' &&
            (language === 'zh-CN' ? '所有笔记' : 'All Notes')}
          {selectedFolder === 'notes' &&
            (language === 'zh-CN' ? '笔记' : 'Notes')}
          {selectedFolder === 'notebooks' &&
            (language === 'zh-CN' ? '笔记本' : 'Notebooks')}
          {selectedFolder === 'tags' &&
            (language === 'zh-CN' ? '标签' : 'Tags')}
          {selectedFolder === 'trash' &&
            (language === 'zh-CN' ? '垃圾箱' : 'Trash')}
        </h3>
        <div className="note-list-actions">
          <button className="search-btn">
            {language === 'zh-CN' ? '搜索' : 'Search'}
          </button>
        </div>
      </div>
      <div className="note-list-content">
        {mockNotes.map(note => (
          <div
            key={note.id}
            className={`note-item ${selectedNote === note.id ? 'active' : ''}`}
            onClick={() => onNoteSelect(note.id)}
          >
            <div className="note-title">{note.title}</div>
            <div className="note-preview">{note.preview}</div>
            <div className="note-meta">{note.updatedAt}</div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default NoteList;
