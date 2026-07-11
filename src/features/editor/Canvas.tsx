import {
  useRef,
  useCallback,
  useEffect,
  useMemo,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import { Stage, Layer, Rect, Text, Group, Transformer } from "react-konva";
import type Konva from "konva";
import { useEditorStore } from "./editorStore";

interface CanvasProps {
  width: number;
  height: number;
}

export function Canvas({ width, height }: CanvasProps) {
  const stageRef = useRef<Konva.Stage>(null);
  const transformerRef = useRef<Konva.Transformer>(null);

  const {
    widgets,
    selectedId,
    selectWidget,
    updateWidget,
    zoom,
    panX,
    panY,
    showGrid,
    snapToGrid,
    gridSize,
    pushHistory,
  } = useEditorStore();

  // Attach transformer to selected node
  useEffect(() => {
    const stage = stageRef.current;
    const transformer = transformerRef.current;
    if (!stage || !transformer) return;

    if (selectedId) {
      const node = stage.findOne(`#${selectedId}`);
      if (node) {
        transformer.nodes([node]);
        transformer.getLayer()?.batchDraw();
        return;
      }
    }
    transformer.nodes([]);
    transformer.getLayer()?.batchDraw();
  }, [selectedId]);

  const snapPosition = useCallback(
    (val: number) => {
      if (!snapToGrid) return val;
      return Math.round(val / gridSize) * gridSize;
    },
    [snapToGrid, gridSize],
  );

  const handleStageClick = useCallback(
    (e: Konva.KonvaEventObject<MouseEvent>) => {
      if (e.target === e.target.getStage()) {
        selectWidget(null);
        return;
      }
      const id = e.target.id();
      if (id) selectWidget(id);
    },
    [selectWidget],
  );

  const handleDragEnd = useCallback(
    (id: string, e: Konva.KonvaEventObject<DragEvent>) => {
      const x = snapPosition(e.target.x());
      const y = snapPosition(e.target.y());
      updateWidget(id, { x, y });
      pushHistory();
    },
    [snapPosition, updateWidget, pushHistory],
  );

  const handleTransformEnd = useCallback(
    (id: string, e: Konva.KonvaEventObject<Event>) => {
      const node = e.target;
      const scaleX = node.scaleX();
      const scaleY = node.scaleY();

      node.scaleX(1);
      node.scaleY(1);

      updateWidget(id, {
        x: snapPosition(node.x()),
        y: snapPosition(node.y()),
        width: Math.max(20, node.width() * scaleX),
        height: Math.max(20, node.height() * scaleY),
        rotation: node.rotation(),
      });
      pushHistory();
    },
    [snapPosition, updateWidget, pushHistory],
  );

  // Grid lines — useMemo 避免每次 selectedId/widgets/zoom 变化都重建数百个 Rect
  const gridLines = useMemo(() => {
    const lines: ReactNode[] = [];
    if (showGrid) {
      for (let i = 0; i <= width / gridSize; i++) {
        lines.push(
          <Rect
            key={`gv-${i}`}
            x={i * gridSize}
            y={0}
            width={1}
            height={height}
            fill="rgba(255,255,255,0.03)"
          />,
        );
      }
      for (let i = 0; i <= height / gridSize; i++) {
        lines.push(
          <Rect
            key={`gh-${i}`}
            x={0}
            y={i * gridSize}
            width={width}
            height={1}
            fill="rgba(255,255,255,0.03)"
          />,
        );
      }
    }
    return lines;
  }, [showGrid, width, height, gridSize]);

  return (
    <div
      className="editor-canvas"
      role="region"
      aria-label="场景画布"
      tabIndex={0}
      onKeyDown={(e: ReactKeyboardEvent) => {
        if (e.key === "Delete" || e.key === "Backspace") {
          if (selectedId) {
            useEditorStore.getState().removeWidget(selectedId);
          }
        }
      }}
    >
      <Stage
        ref={stageRef}
        width={width}
        height={height}
        scaleX={zoom}
        scaleY={zoom}
        x={panX}
        y={panY}
        onClick={handleStageClick}
        style={{ background: "#0a0a1a" }}
      >
        <Layer>
          {gridLines}
          {widgets.map((w) => (
            <Group
              key={w.id}
              id={w.id}
              x={w.x}
              y={w.y}
              width={w.width}
              height={w.height}
              rotation={w.rotation}
              draggable
              onDragEnd={(e) => handleDragEnd(w.id, e)}
              onTransformEnd={(e) => handleTransformEnd(w.id, e)}
            >
              <Rect
                width={w.width}
                height={w.height}
                fill="rgba(26, 26, 46, 0.8)"
                stroke={selectedId === w.id ? "#00bfff" : "rgba(255,255,255,0.1)"}
                strokeWidth={selectedId === w.id ? 2 : 1}
                cornerRadius={4}
              />
              <Text
                text={w.name || w.widget_type}
                fontSize={12}
                fill="rgba(255,255,255,0.6)"
                padding={8}
                width={w.width}
                height={w.height}
                align="center"
                verticalAlign="middle"
              />
            </Group>
          ))}
          <Transformer
            ref={transformerRef}
            borderStroke="#00bfff"
            anchorFill="#00bfff"
            anchorStroke="#00bfff"
            anchorSize={8}
            rotateEnabled
            keepRatio={false}
          />
        </Layer>
      </Stage>
    </div>
  );
}
