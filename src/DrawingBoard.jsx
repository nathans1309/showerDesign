import React, { useState, useRef, useEffect } from 'react';
import './DrawingBoard.css';

const PIXELS_PER_INCH = 10;
const MIN_SIZE = 20;

export default function DrawingBoard() {
  const [shapes, setShapes] = useState([]);
  const [selectedShapeId, setSelectedShapeId] = useState(null);
  const [tool, setTool] = useState('shape'); // 'shape' | 'hole' | 'hinge' | 'cutout'
  
  // Undo/Redo history
  const [history, setHistory] = useState([[]]);
  const [historyStep, setHistoryStep] = useState(0);
  const hasDragged = useRef(false);

  // State for current interaction
  const [interaction, setInteraction] = useState({
    type: 'idle', // 'idle', 'drawing', 'moving', 'resizing', 'moving-hole', 'moving-hinge', 'drawing-cutout', 'moving-cutout'
    startPos: { x: 0, y: 0 },
    shapeOrig: null,
    itemOrig: null,
    corner: null,
  });

  const [currentShape, setCurrentShape] = useState(null);
  const boardRef = useRef(null);

  // 1 inch = 10px
  const toInches = (px) => Math.round(px / PIXELS_PER_INCH);

  const getLocalCoordinates = (e) => {
    const rect = boardRef.current.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const commitHistory = (newShapes) => {
    const newHistory = history.slice(0, historyStep + 1);
    newHistory.push(newShapes);
    setHistory(newHistory);
    setHistoryStep(newHistory.length - 1);
  };

  const handleUndo = () => {
    if (historyStep > 0) {
      const prevStep = historyStep - 1;
      setHistoryStep(prevStep);
      setShapes(history[prevStep]);
      setSelectedShapeId(null);
      setInteraction({ type: 'idle', startPos: { x: 0, y: 0 }, shapeOrig: null, itemOrig: null, corner: null });
    }
  };

  // Listen for Cmd+Z / Ctrl+Z
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'z') {
        e.preventDefault();
        handleUndo();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [historyStep, history]);

  const handleBoardMouseDown = (e) => {
    hasDragged.current = false;
    // If we're in tool modes, clicking on the empty board does nothing
    if (tool !== 'shape') {
      setSelectedShapeId(null);
      return;
    }

    // If clicking directly on the board, start drawing a new shape
    if (e.target.classList.contains('drawing-board')) {
      const { x, y } = getLocalCoordinates(e);
      setInteraction({ type: 'drawing', startPos: { x, y } });
      setCurrentShape({ x, y, width: 0, height: 0 });
      setSelectedShapeId(null);
    } else {
      setSelectedShapeId(null);
    }
  };

  const handleShapeMouseDown = (e, shape) => {
    e.stopPropagation();
    hasDragged.current = false;

    if (tool === 'cutout') {
      const rect = e.currentTarget.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      
      setInteraction({ type: 'drawing-cutout', startPos: { x, y } });
      setSelectedShapeId(shape.id);
      setCurrentShape({ x, y, width: 0, height: 0, parentId: shape.id });
      return;
    }

    if (tool === 'hole' || tool === 'hinge') {
      // Find local coordinates inside the shape
      const rect = e.currentTarget.getBoundingClientRect();
      const itemX = e.clientX - rect.left;
      const itemY = e.clientY - rect.top;
      
      const newShapes = shapes.map(s => {
        if (s.id === shape.id) {
          if (tool === 'hole') {
            const newHoles = [...(s.holes || []), { id: Date.now(), x: itemX, y: itemY }];
            return { ...s, holes: newHoles };
          } else if (tool === 'hinge') {
            const newHinges = [...(s.hinges || []), { id: Date.now(), x: itemX, y: itemY }];
            return { ...s, hinges: newHinges };
          }
        }
        return s;
      });
      setShapes(newShapes);
      commitHistory(newShapes);
      return;
    }

    setSelectedShapeId(shape.id);
    const { x, y } = getLocalCoordinates(e);
    setInteraction({ type: 'moving', startPos: { x, y }, shapeOrig: { ...shape } });
  };

  const handleHandleMouseDown = (e, shape, corner) => {
    e.stopPropagation();
    hasDragged.current = false;
    if (tool !== 'shape') return;
    
    setSelectedShapeId(shape.id);
    const { x, y } = getLocalCoordinates(e);
    setInteraction({ type: 'resizing', startPos: { x, y }, shapeOrig: { ...shape }, corner });
  };

  const handleItemMouseDown = (e, shape, item, itemType) => {
    e.stopPropagation();
    hasDragged.current = false;
    setSelectedShapeId(shape.id);
    const { x, y } = getLocalCoordinates(e);
    setInteraction({ 
      type: `moving-${itemType}`, 
      startPos: { x, y }, 
      shapeOrig: { ...shape },
      itemOrig: { ...item }
    });
  };

  const handleMouseMove = (e) => {
    if (interaction.type === 'idle' || (tool !== 'shape' && !interaction.type.startsWith('moving-') && !interaction.type.startsWith('drawing-'))) return;

    hasDragged.current = true;

    const { x: currentX, y: currentY } = getLocalCoordinates(e);
    const dx = currentX - interaction.startPos.x;
    const dy = currentY - interaction.startPos.y;

    if (interaction.type === 'drawing' || interaction.type === 'drawing-cutout') {
      const width = Math.abs(dx);
      const height = Math.abs(dy);
      // Determine top-left corner based on mouse direction
      const x = dx < 0 ? interaction.startPos.x - width : interaction.startPos.x;
      const y = dy < 0 ? interaction.startPos.y - height : interaction.startPos.y;

      setCurrentShape({ ...currentShape, x, y, width, height });
    } 
    else if (interaction.type === 'moving') {
      const newShapes = shapes.map(s => {
        if (s.id === selectedShapeId) {
          return {
            ...s,
            x: interaction.shapeOrig.x + dx,
            y: interaction.shapeOrig.y + dy,
          };
        }
        return s;
      });
      setShapes(newShapes);
    }
    else if (interaction.type.startsWith('moving-')) {
      const isHole = interaction.type === 'moving-hole';
      const isHinge = interaction.type === 'moving-hinge';
      const arrayName = isHole ? 'holes' : isHinge ? 'hinges' : 'cutouts';
      
      const newShapes = shapes.map(s => {
        if (s.id === interaction.shapeOrig.id) {
          const newItems = (s[arrayName] || []).map(item => {
            if (item.id === interaction.itemOrig.id) {
              return {
                ...item,
                x: interaction.itemOrig.x + dx,
                y: interaction.itemOrig.y + dy,
              };
            }
            return item;
          });
          return { ...s, [arrayName]: newItems };
        }
        return s;
      });
      setShapes(newShapes);
    }
    else if (interaction.type === 'resizing') {
      const { shapeOrig, corner } = interaction;
      let newX = shapeOrig.x;
      let newY = shapeOrig.y;
      let newWidth = shapeOrig.width;
      let newHeight = shapeOrig.height;

      // Resizing logic for generic rectangle
      if (corner === 'se') {
        newWidth = Math.max(MIN_SIZE, shapeOrig.width + dx);
        newHeight = Math.max(MIN_SIZE, shapeOrig.height + dy);
      } else if (corner === 'nw') {
        newWidth = Math.max(MIN_SIZE, shapeOrig.width - dx);
        newHeight = Math.max(MIN_SIZE, shapeOrig.height - dy);
        newX = shapeOrig.x + (shapeOrig.width - newWidth);
        newY = shapeOrig.y + (shapeOrig.height - newHeight);
      } else if (corner === 'ne') {
        newWidth = Math.max(MIN_SIZE, shapeOrig.width + dx);
        newHeight = Math.max(MIN_SIZE, shapeOrig.height - dy);
        newY = shapeOrig.y + (shapeOrig.height - newHeight);
      } else if (corner === 'sw') {
        newWidth = Math.max(MIN_SIZE, shapeOrig.width - dx);
        newHeight = Math.max(MIN_SIZE, shapeOrig.height + dy);
        newX = shapeOrig.x + (shapeOrig.width - newWidth);
      }

      const newShapes = shapes.map(s => {
        if (s.id === selectedShapeId) {
          return { ...s, x: newX, y: newY, width: newWidth, height: newHeight };
        }
        return s;
      });
      setShapes(newShapes);
    }
  };

  const handleMouseUp = () => {
    if (interaction.type === 'drawing' && currentShape && currentShape.width >= MIN_SIZE && currentShape.height >= MIN_SIZE) {
      const newShapes = [...shapes, { ...currentShape, id: Date.now(), holes: [], hinges: [], cutouts: [], thickness: '1/2"' }];
      setShapes(newShapes);
      commitHistory(newShapes);
    } else if (interaction.type === 'drawing-cutout' && currentShape && currentShape.width >= MIN_SIZE && currentShape.height >= MIN_SIZE) {
      const newShapes = shapes.map(s => {
        if (s.id === currentShape.parentId) {
          const newCutouts = [...(s.cutouts || []), { id: Date.now(), x: currentShape.x, y: currentShape.y, width: currentShape.width, height: currentShape.height }];
          return { ...s, cutouts: newCutouts };
        }
        return s;
      });
      setShapes(newShapes);
      commitHistory(newShapes);
    } else if (
      (interaction.type.startsWith('moving') || interaction.type === 'resizing') && 
      hasDragged.current
    ) {
      commitHistory(shapes);
    }

    setInteraction({ type: 'idle', startPos: { x: 0, y: 0 }, shapeOrig: null, itemOrig: null, corner: null });
    setCurrentShape(null);
    hasDragged.current = false;
  };

  const handleThicknessChange = (e) => {
    const newThickness = e.target.value;
    const newShapes = shapes.map(s => {
      if (s.id === selectedShapeId) {
        return { ...s, thickness: newThickness };
      }
      return s;
    });
    setShapes(newShapes);
    commitHistory(newShapes);
  };

  const selectedShape = shapes.find(s => s.id === selectedShapeId);

  return (
    <div className="app-container">
      <div className="drawing-workspace">
        <div className="toolbar">
          <button 
            className={tool === 'shape' ? 'active' : ''} 
            onClick={() => { setTool('shape'); setSelectedShapeId(null); }}
          >
            Draw / Move Shapes
          </button>
          <button 
            className={tool === 'hole' ? 'active' : ''} 
            onClick={() => { setTool('hole'); setSelectedShapeId(null); }}
          >
            Add 1&quot; Holes
          </button>
          <button 
            className={tool === 'hinge' ? 'active' : ''} 
            onClick={() => { setTool('hinge'); setSelectedShapeId(null); }}
          >
            Add 3&quot; Hinges
          </button>
          <button 
            className={tool === 'cutout' ? 'active' : ''} 
            onClick={() => { setTool('cutout'); setSelectedShapeId(null); }}
          >
            Draw Cutout
          </button>

          <button 
            className="undo-btn" 
            onClick={handleUndo} 
            disabled={historyStep === 0}
            title="Undo (Ctrl+Z / Cmd+Z)"
          >
            Undo
          </button>
        </div>

        <div className="drawing-board-container" onMouseDown={() => setSelectedShapeId(null)}>
          <div 
            className={`drawing-board ${(tool !== 'shape') ? 'tool-mode' : ''}`}
            ref={boardRef}
            onMouseDown={handleBoardMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
          >
            {shapes.map((shape) => {
              const isSelected = selectedShapeId === shape.id;
              return (
                <div
                  key={shape.id}
                  className={`shape ${isSelected && tool === 'shape' ? 'selected' : ''}`}
                  style={{
                    left: shape.x,
                    top: shape.y,
                    width: shape.width,
                    height: shape.height,
                    cursor: (tool !== 'shape') ? 'crosshair' : 'grab'
                  }}
                  onMouseDown={(e) => handleShapeMouseDown(e, shape)}
                >
                  <span className="dimension">{toInches(shape.width)}&quot; x {toInches(shape.height)}&quot;</span>
                  
                  {/* Render cutouts */}
                  {shape.cutouts && shape.cutouts.map(cutout => (
                    <div 
                      key={cutout.id} 
                      className="cutout" 
                      style={{ left: cutout.x, top: cutout.y, width: cutout.width, height: cutout.height }} 
                      title="Cutout box"
                      onMouseDown={(e) => handleItemMouseDown(e, shape, cutout, 'cutout')}
                    >
                      <span className="dimension">{toInches(cutout.width)}&quot; x {toInches(cutout.height)}&quot;</span>
                    </div>
                  ))}

                  {/* Draw current cutout if active in this shape */}
                  {interaction.type === 'drawing-cutout' && currentShape && currentShape.parentId === shape.id && currentShape.width > 0 && currentShape.height > 0 && (
                    <div
                      className="cutout current-drawing"
                      style={{
                        left: currentShape.x,
                        top: currentShape.y,
                        width: currentShape.width,
                        height: currentShape.height,
                      }}
                    >
                      <span className="dimension">{toInches(currentShape.width)}&quot; x {toInches(currentShape.height)}&quot;</span>
                    </div>
                  )}

                  {/* Render holes for this shape */}
                  {shape.holes && shape.holes.map(hole => (
                    <div 
                      key={hole.id} 
                      className="hole" 
                      style={{ left: hole.x - 5, top: hole.y - 5 }} 
                      title="1 inch hole"
                      onMouseDown={(e) => handleItemMouseDown(e, shape, hole, 'hole')}
                    />
                  ))}

                  {/* Render hinges for this shape */}
                  {shape.hinges && shape.hinges.map(hinge => (
                    <div 
                      key={hinge.id} 
                      className="hinge" 
                      style={{ left: hinge.x - 15, top: hinge.y - 15 }} 
                      title="3 inch hinge"
                      onMouseDown={(e) => handleItemMouseDown(e, shape, hinge, 'hinge')}
                    />
                  ))}

                  {isSelected && tool === 'shape' && (
                    <>
                      <div className="resize-handle nw" onMouseDown={(e) => handleHandleMouseDown(e, shape, 'nw')} />
                      <div className="resize-handle ne" onMouseDown={(e) => handleHandleMouseDown(e, shape, 'ne')} />
                      <div className="resize-handle sw" onMouseDown={(e) => handleHandleMouseDown(e, shape, 'sw')} />
                      <div className="resize-handle se" onMouseDown={(e) => handleHandleMouseDown(e, shape, 'se')} />
                    </>
                  )}
                </div>
              );
            })}
            
            {interaction.type === 'drawing' && currentShape && currentShape.width > 0 && currentShape.height > 0 && (
              <div
                className="shape current-drawing"
                style={{
                  left: currentShape.x,
                  top: currentShape.y,
                  width: currentShape.width,
                  height: currentShape.height,
                }}
              >
                <span className="dimension">{toInches(currentShape.width)}&quot; x {toInches(currentShape.height)}&quot;</span>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="properties-sidebar">
        <h2>Properties</h2>
        {selectedShape ? (
          <div className="properties-content">
            <div className="property-group">
              <label>Dimensions:</label>
              <div>{toInches(selectedShape.width)}&quot; x {toInches(selectedShape.height)}&quot;</div>
            </div>
            
            <div className="property-group">
              <label>Glass Thickness:</label>
              <select value={selectedShape.thickness || '1/2"'} onChange={handleThicknessChange}>
                <option value='1/2"'>1/2&quot;</option>
                <option value='3/8"'>3/8&quot;</option>
              </select>
            </div>

            <div className="property-stats">
              <div><strong>Holes:</strong> {selectedShape.holes?.length || 0}</div>
              <div><strong>Hinges:</strong> {selectedShape.hinges?.length || 0}</div>
              <div><strong>Cutouts:</strong> {selectedShape.cutouts?.length || 0}</div>
            </div>
          </div>
        ) : (
          <div className="no-selection">Select a shape to view and edit its properties.</div>
        )}
      </div>
    </div>
  );
}
