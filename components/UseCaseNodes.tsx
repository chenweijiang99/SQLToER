import React from 'react';
import { Handle, Position, NodeResizer } from 'reactflow';

interface ActorNodeProps {
  data: {
    label: string;
  };
  selected?: boolean;
}

export const ActorNode: React.FC<ActorNodeProps> = ({ data, selected }) => {
  const handleStyle = {
    width: '12px',
    height: '12px',
    background: '#3b82f6',
    border: '2px solid white',
    opacity: selected ? 1 : 0,
    cursor: 'crosshair',
  };

  return (
    <div className="flex flex-col items-center justify-center">
      {/* 火柴人图标 */}
      <svg width="40" height="60" viewBox="0 0 40 60" className="text-slate-800">
        {/* 头部 */}
        <circle cx="20" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="2" />
        {/* 身体 */}
        <line x1="20" y1="18" x2="20" y2="40" stroke="currentColor" strokeWidth="2" />
        {/* 手臂 */}
        <line x1="20" y1="24" x2="8" y2="34" stroke="currentColor" strokeWidth="2" />
        <line x1="20" y1="24" x2="32" y2="34" stroke="currentColor" strokeWidth="2" />
        {/* 腿 */}
        <line x1="20" y1="40" x2="10" y2="58" stroke="currentColor" strokeWidth="2" />
        <line x1="20" y1="40" x2="30" y2="58" stroke="currentColor" strokeWidth="2" />
      </svg>
      {/* 名称 */}
      <div className="mt-2 px-2 py-1 bg-white border border-slate-300 rounded text-xs font-medium text-slate-700 whitespace-nowrap">
        {data.label}
      </div>

      {/* Source handles */}
      <Handle type="source" position={Position.Top} id="top" style={handleStyle} />
      <Handle type="source" position={Position.Right} id="right" style={handleStyle} />
      <Handle type="source" position={Position.Bottom} id="bottom" style={handleStyle} />
      <Handle type="source" position={Position.Left} id="left" style={handleStyle} />

      {/* Target handles (hidden) */}
      <Handle type="target" position={Position.Top} id="top-target" style={{...handleStyle, opacity: 0}} />
      <Handle type="target" position={Position.Right} id="right-target" style={{...handleStyle, opacity: 0}} />
      <Handle type="target" position={Position.Bottom} id="bottom-target" style={{...handleStyle, opacity: 0}} />
      <Handle type="target" position={Position.Left} id="left-target" style={{...handleStyle, opacity: 0}} />
    </div>
  );
};

interface UseCaseNodeProps {
  data: {
    label: string;
  };
  selected?: boolean;
}

export const UseCaseNode: React.FC<UseCaseNodeProps> = ({ data, selected }) => {
  const handleStyle = {
    width: '12px',
    height: '12px',
    background: '#3b82f6',
    border: '2px solid white',
    opacity: selected ? 1 : 0,
    cursor: 'crosshair',
  };

  return (
    <div className="px-4 py-2 bg-white border-2 border-slate-800 rounded-full min-w-[100px] text-center relative">
      <div className="text-sm font-medium text-slate-800">
        {data.label}
      </div>

      {/* Source handles */}
      <Handle type="source" position={Position.Top} id="top" style={handleStyle} />
      <Handle type="source" position={Position.Right} id="right" style={handleStyle} />
      <Handle type="source" position={Position.Bottom} id="bottom" style={handleStyle} />
      <Handle type="source" position={Position.Left} id="left" style={handleStyle} />

      {/* Target handles (hidden) */}
      <Handle type="target" position={Position.Top} id="top-target" style={{...handleStyle, opacity: 0}} />
      <Handle type="target" position={Position.Right} id="right-target" style={{...handleStyle, opacity: 0}} />
      <Handle type="target" position={Position.Bottom} id="bottom-target" style={{...handleStyle, opacity: 0}} />
      <Handle type="target" position={Position.Left} id="left-target" style={{...handleStyle, opacity: 0}} />
    </div>
  );
};

interface BoundaryNodeProps {
  data: {
    label: string;
  };
  selected?: boolean;
}

export const BoundaryNode: React.FC<BoundaryNodeProps> = ({ data, selected }) => {
  return (
    <div className="border-2 border-dashed border-slate-400 bg-slate-50/30 rounded-lg w-full h-full relative">
      <NodeResizer
        color="#3b82f6"
        isVisible={selected}
        minWidth={200}
        minHeight={150}
      />
      <div className="absolute top-2 left-0 right-0 text-center text-sm font-semibold text-slate-600">{data.label}</div>
    </div>
  );
};
