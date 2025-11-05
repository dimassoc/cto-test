import React, { useState, useEffect } from 'react';
import './Editor.css';

interface EditorProps {
  noteId: string | null;
  language: string;
}

const Editor: React.FC<EditorProps> = ({ noteId, language }) => {
  const [content, setContent] = useState<string>('');
  const [title, setTitle] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);

  useEffect(() => {
    if (noteId) {
      setIsLoading(true);
      // Mock loading note content
      setTimeout(() => {
        if (noteId === '1') {
          setTitle(
            language === 'zh-CN' ? '欢迎使用笔记应用' : 'Welcome to Notes App'
          );
          setContent(
            language === 'zh-CN'
              ? '# 欢迎使用笔记应用\n\n这是一个功能强大的笔记应用，采用三栏布局设计：\n\n## 主要功能\n\n1. **侧边栏** - 浏览和管理文件夹\n2. **笔记列表** - 查看和选择笔记\n3. **编辑器** - 编写和编辑笔记内容\n\n## 快捷键\n\n- `Ctrl + N` - 新建笔记\n- `Ctrl + S` - 保存笔记\n- `Ctrl + F` - 搜索笔记\n\n开始使用吧！'
              : '# Welcome to Notes App\n\nThis is a powerful note-taking app with a three-pane layout:\n\n## Main Features\n\n1. **Sidebar** - Browse and manage folders\n2. **Note List** - View and select notes\n3. **Editor** - Write and edit note content\n\n## Shortcuts\n\n- `Ctrl + N` - New note\n- `Ctrl + S` - Save note\n- `Ctrl + F` - Search notes\n\nGet started now!'
          );
        } else if (noteId === '2') {
          setTitle(language === 'zh-CN' ? '项目计划' : 'Project Plan');
          setContent(
            language === 'zh-CN'
              ? '# 项目计划\n\n## 本周任务\n\n- [ ] 完成用户界面设计\n- [ ] 实现数据同步功能\n- [ ] 添加搜索功能\n- [ ] 优化性能\n\n## 下周计划\n\n- [ ] 开始测试阶段\n- [ ] 修复发现的bug\n- [ ] 准备发布版本'
              : "# Project Plan\n\n## This Week's Tasks\n\n- [ ] Complete UI design\n- [ ] Implement data sync\n- [ ] Add search functionality\n- [ ] Optimize performance\n\n## Next Week\n\n- [ ] Start testing phase\n- [ ] Fix discovered bugs\n- [ ] Prepare release version"
          );
        } else if (noteId === '3') {
          setTitle(language === 'zh-CN' ? '会议记录' : 'Meeting Notes');
          setContent(
            language === 'zh-CN'
              ? '# 团队会议记录\n\n**日期：** 2024年1月15日\n**参会人员：** 全体开发团队\n\n## 讨论议题\n\n1. 项目进度回顾\n2. 技术难点讨论\n3. 下一阶段计划\n\n## 决定事项\n\n- 采用新的技术栈\n- 调整开发时间表\n- 增加代码审查流程\n\n## 行动项目\n\n- 张三：技术研究报告\n- 李四：更新项目文档\n- 王五：安排下次会议'
              : '# Team Meeting Notes\n\n**Date:** January 15, 2024\n**Attendees:** Entire development team\n\n## Discussion Topics\n\n1. Project progress review\n2. Technical challenges discussion\n3. Next phase planning\n\n## Decisions\n\n- Adopt new tech stack\n- Adjust development timeline\n- Add code review process\n\n## Action Items\n\n- John: Technical research report\n- Jane: Update project documentation\n- Bob: Schedule next meeting'
          );
        }
        setIsLoading(false);
      }, 500);
    } else {
      setTitle('');
      setContent('');
    }
  }, [noteId, language]);

  const handleTitleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setTitle(e.target.value);
  };

  const handleContentChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setContent(e.target.value);
  };

  if (!noteId) {
    return (
      <div className="editor editor-empty">
        <div className="empty-state">
          <div className="empty-icon">📝</div>
          <h3>
            {language === 'zh-CN'
              ? '选择一个笔记开始编辑'
              : 'Select a note to start editing'}
          </h3>
          <p>
            {language === 'zh-CN'
              ? '从左侧列表中选择笔记，或创建新笔记'
              : 'Select a note from the list on the left, or create a new note'}
          </p>
        </div>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="editor editor-loading">
        <div className="loading-state">
          <div className="loading-spinner"></div>
          <p>{language === 'zh-CN' ? '加载中...' : 'Loading...'}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="editor">
      <div className="editor-header">
        <input
          type="text"
          className="editor-title"
          value={title}
          onChange={handleTitleChange}
          placeholder={language === 'zh-CN' ? '无标题' : 'Untitled'}
        />
        <div className="editor-actions">
          <button className="save-btn">
            {language === 'zh-CN' ? '保存' : 'Save'}
          </button>
        </div>
      </div>
      <div className="editor-content">
        <textarea
          className="editor-textarea"
          value={content}
          onChange={handleContentChange}
          placeholder={
            language === 'zh-CN'
              ? '开始编写笔记...'
              : 'Start writing your note...'
          }
        />
      </div>
    </div>
  );
};

export default Editor;
