import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/titillium-web/400.css';
import '@fontsource/titillium-web/600.css';
import '@fontsource/titillium-web/700.css';
import '@fontsource/titillium-web/900.css';
import '@fontsource/roboto-mono/400.css';
import '@fontsource/roboto-mono/500.css';
import '@fontsource/roboto-mono/700.css';
import './styles.css';
import './workspace.css';
import './broadcast.css';
import { App } from './App';
import { connect } from './store';

connect();

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
