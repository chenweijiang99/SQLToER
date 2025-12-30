import React, { useCallback } from 'react';
import { useStore, getStraightPath, EdgeProps, EdgeLabelRenderer } from 'reactflow';
import { getFloatingEdgeParams } from '../utils/edgeUtils';

export const FloatingEdge = ({
  id,
  source,
  target,
  style,
  markerEnd,
  label,
  labelStyle,
  labelBgStyle
}: EdgeProps) => {
  const sourceNode = useStore(useCallback((store) => store.nodeInternals.get(source), [source]));
  const targetNode = useStore(useCallback((store) => store.nodeInternals.get(target), [target]));

  if (!sourceNode || !targetNode) {
    return null;
  }

  const { sx, sy, tx, ty } = getFloatingEdgeParams(sourceNode, targetNode);

  const [edgePath, labelX, labelY] = getStraightPath({
    sourceX: sx,
    sourceY: sy,
    targetX: tx,
    targetY: ty,
  });

  // 处理 markerEnd - 直接使用传递过来的值
  let markerEndValue: string | undefined;
  if (typeof markerEnd === 'string') {
    markerEndValue = markerEnd;
  } else if (markerEnd && typeof markerEnd === 'object') {
    // ReactFlow 会自动处理对象类型的 markerEnd
    markerEndValue = undefined;
  }

  return (
    <>
      <defs>
        {/* 空心箭头用于泛化关系 */}
        <marker
          id="hollow-arrow"
          viewBox="0 0 10 10"
          refX="9"
          refY="5"
          markerWidth="6"
          markerHeight="6"
          orient="auto"
        >
          <path
            d="M 0 0 L 10 5 L 0 10 z"
            fill="white"
            stroke="black"
            strokeWidth="1"
          />
        </marker>
      </defs>
      <path
        id={id}
        className="react-flow__edge-path"
        d={edgePath}
        style={style}
        markerEnd={markerEndValue}
      />
      {label && (
        <EdgeLabelRenderer>
          <div
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
              pointerEvents: 'all',
              ...labelBgStyle,
            }}
            className="nodrag nopan"
          >
            <div style={labelStyle}>{label}</div>
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
};
