import React from 'react';
import DrawingBoard from './DrawingBoard';
import './App.css';

function App() {
  return (
    <div className="app-container">
      <header className="app-header">
        <h1>Shower Design Board</h1>
        <p>Click and drag to add square shapes</p>
      </header>
      <main className="main-content">
        <DrawingBoard />
      </main>
    </div>
  );
}

export default App;
