import { MemoryRouter as Router, Routes, Route } from 'react-router-dom';
import { App as AntdApp, ConfigProvider } from 'antd';
import './App.css';
import { SongListView } from './views/SongListView';
import { SongView } from './views/SongView';
import { ExerciseListView } from './views/ExerciseListView';
import { ExerciseEditorView } from './views/ExerciseEditorView';
import { ExerciseView } from './views/ExerciseView';
import { ProgressView } from './views/ProgressView';
import { antdTheme } from './antdTheme';
import { AppProvider } from './context/AppContext';
import { InputProvider } from './context/InputContext';
import { SongViewSettingsProvider } from './context/SongViewSettingsContext';
import { useAppUpdate } from './hooks/useAppUpdate';
import { useFullScreenShortcut } from './hooks/useFullScreen';
import { ErrorBoundary } from './components/ErrorBoundary';
import { NoteColorsProvider } from './context/NoteColorsContext';

function UpdateNotifier() {
  useAppUpdate();

  return undefined;
}

function Shortcuts() {
  useFullScreenShortcut();

  return undefined;
}

export default function App() {
  return (
    <ErrorBoundary>
      <ConfigProvider theme={antdTheme}>
        <AntdApp>
          <UpdateNotifier />
          <Shortcuts />
          <AppProvider>
            <InputProvider>
              <SongViewSettingsProvider>
                <NoteColorsProvider>
                  <Router>
                    <Routes>
                      <Route path="/exercises" element={<ExerciseListView />} />
                      <Route
                        path="/exercises/:exerciseId"
                        element={<ExerciseView />}
                      />
                      <Route
                        path="/exercises/new"
                        element={<ExerciseEditorView />}
                      />
                      <Route
                        path="/exercises/:exerciseId/edit"
                        element={<ExerciseEditorView />}
                      />
                      <Route path="/progress" element={<ProgressView />} />
                      <Route path="/" element={<SongListView />}>
                        <Route path=":id" element={<SongView />} />
                      </Route>
                    </Routes>
                  </Router>
                </NoteColorsProvider>
              </SongViewSettingsProvider>
            </InputProvider>
          </AppProvider>
        </AntdApp>
      </ConfigProvider>
    </ErrorBoundary>
  );
}
