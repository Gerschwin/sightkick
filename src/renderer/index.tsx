import { createRoot } from 'react-dom/client';
import App from './App';
import { ProfileGate } from './views/ProfilePicker';

const container = document.getElementById('root') as HTMLElement;
const root = createRoot(container);

root.render(
  <ProfileGate>
    <App />
  </ProfileGate>,
);
