import React, { useState, useEffect } from 'react';
import Sidebar from './components/Sidebar';
import NoteList from './components/NoteList';
import Editor from './components/Editor';
import './styles/App.css';

const App: React.FC = () => {
  const [selectedNote, setSelectedNote] = useState<string | null>(null);
  const [selectedFolder, setSelectedFolder] = useState<string>('all');
  const [language, setLanguage] = useState<string>('zh-CN');

  useEffect(() => {
    // Get language from electron store
    if (window.electronAPI) {
      window.electronAPI.getLanguage().then(setLanguage);
    }
  }, []);

  const handleNoteSelect = (noteId: string) => {
    setSelectedNote(noteId);
  };

  const handleFolderSelect = (folderId: string) => {
    setSelectedFolder(folderId);
    setSelectedNote(null);
  };

  return (
    <div className="app">
      <div className="app-layout">
        <Sidebar
          selectedFolder={selectedFolder}
          onFolderSelect={handleFolderSelect}
          language={language}
        />
        <NoteList
          selectedFolder={selectedFolder}
          selectedNote={selectedNote}
          onNoteSelect={handleNoteSelect}
          language={language}
        />
        <Editor noteId={selectedNote} language={language} />
      </div>
    </div>
  );
};

export default App;
