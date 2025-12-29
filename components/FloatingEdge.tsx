import React, { useCallback } from 'react';
import { useStore, getStraightPath, EdgeProps } from 'reactflow';
import { getFloatingEdgeParams } from '../utils/edgeUtils';

export const FloatingEdge = ({ id, source, target, style, markerEnd }: EdgeProps) => {
  const sourceNode = useStore(useCallback((store) => store.nodeInternals.get(source), [source]));
  const targetNode = useStore(useCallback((store) => store.nodeInternals.get(target), [target]));

  if (!sourceNode || !targetNode) {
    return null;
  }

  const { sx, sy, tx, ty } = getFloatingEdgeParams(sourceNode, targetNode);

  const [edgePath] = getStraightPath({
    sourceX: sx,
    sourceY: sy,
    targetX: tx,
    targetY: ty,
  });

  return (
    <path
      id={id}
      className="react-flow__edge-path"
      d={edgePath}
      strokeWidth={1.5}
      markerEnd={markerEnd}
      style={style}
    />
  );
};
