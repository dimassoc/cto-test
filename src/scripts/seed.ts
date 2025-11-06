import { connectToDatabase } from '../db/connection.js';
import { runMigrations } from '../db/migrate.js';
import { DataAccessLayer } from '../dal/index.js';

async function seed() {
  const db = connectToDatabase();
  try {
    await runMigrations(db);
    const dal = new DataAccessLayer(db);

    if (dal.listNotebooks().length > 0) {
      console.log('Database already contains data. Skipping seed.');
      return;
    }

    const notebook = dal.createNotebook({ name: 'Getting Started' });
    const note = dal.createNote({
      notebookId: notebook.id,
      title: 'Welcome to Notes',
      markdown: '# Welcome\nThis is your first note. Feel free to edit or delete it.',
      tags: ['welcome', 'example']
    });

    dal.createNote({
      notebookId: notebook.id,
      title: 'Second Note',
      markdown: 'Markdown **content** goes here.',
      tags: ['example']
    });

    console.log('Seeded notebook:', notebook.id);
    console.log('Seeded note:', note.id);
  } finally {
    db.close();
  }
}

seed().catch((error) => {
  console.error('Failed to seed database');
  console.error(error);
  process.exit(1);
});
