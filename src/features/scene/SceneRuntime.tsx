interface SceneRuntimeProps {
  sceneId: string;
}

export function SceneRuntime({ sceneId }: SceneRuntimeProps) {
  return (
    <div className="scene-runtime">
      <div className="scene-info">Scene: {sceneId}</div>
    </div>
  );
}
