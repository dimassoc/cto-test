import { createApp } from './app.js';
import { PORT } from './config.js';

createApp()
  .then((app) => {
    app.listen(PORT, () => {
      console.log(`Server listening on port ${PORT}`);
    });
  })
  .catch((error) => {
    console.error('Failed to start server');
    console.error(error);
    process.exit(1);
  });
