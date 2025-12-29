import React, { memo, useState, useRef, useEffect } from 'react';
import { Handle, Position, NodeProps } from 'reactflow';
import { ERNodeData } from '../types';

/**
 * Floating Handle - A single invisible handle that allows the FloatingEdge logic
 * to calculate the real intersection point.
 */
const FloatingHandle = () => (
  <Handle
    type="source"
    position={Position.Top}
    style={{ top: '50%', left: '50%', transform: 'translate(-50%, -50%)', opacity: 0, pointerEvents: 'none' }}
  />
);

const FloatingTargetHandle = () => (
  <Handle
    type="target"
    position={Position.Top}
    style={{ top: '50%', left: '50%', transform: 'translate(-50%, -50%)', opacity: 0, pointerEvents: 'none' }}
  />
);

/**
 * 可编辑文本组件
 */
const EditableText: React.FC<{
  value: string;
  onChange: (value: string) => void;
  className?: string;
  placeholder?: string;
}> = ({ value, onChange, className = '', placeholder = '' }) => {
  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setEditValue(value);
  }, [value]);

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  const handleDoubleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsEditing(true);
  };

  const handleSubmit = () => {
    if (editValue.trim() !== '') {
      onChange(editValue.trim());
    }
    setIsEditing(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleSubmit();
    } else if (e.key === 'Escape') {
      setEditValue(value);
      setIsEditing(false);
    }
  };

  const handleBlur = () => {
    handleSubmit();
  };

  if (isEditing) {
    return (
      <input
        ref={inputRef}
        type="text"
        value={editValue}
        onChange={(e) => setEditValue(e.target.value)}
        onKeyDown={handleKeyDown}
        onBlur={handleBlur}
        className={`bg-white border border-blue-400 rounded px-1 outline-none text-center shadow-sm ${className}`}
        placeholder={placeholder}
        style={{ width: '100%', minWidth: '60px' }}
      />
    );
  }

  return (
    <div
      className={`cursor-pointer hover:bg-black hover:bg-opacity-5 rounded px-1 ${className}`}
      onDoubleClick={handleDoubleClick}
      title="双击编辑"
    >
      {value || placeholder}
    </div>
  );
};

/**
 * Entity Node (Chen's Notation: Rectangle)
 */
export const EntityNode = memo(({ data, selected }: NodeProps<ERNodeData>) => {
  const handleLabelChange = (newLabel: string) => {
    if (data.onLabelChange) {
      data.onLabelChange(newLabel);
    }
  };

  return (
    <div className={`relative px-4 py-3 shadow-lg rounded-sm bg-blue-50 border-2 min-w-[140px] text-center transition-all ${selected ? 'border-blue-600 ring-2 ring-blue-300' : 'border-blue-500'}`}>
      <FloatingHandle />
      <FloatingTargetHandle />
      <EditableText
        value={data.label}
        onChange={handleLabelChange}
        className="font-bold text-slate-800 text-sm select-none"
        placeholder="实体名称"
      />
    </div>
  );
});

/**
 * Attribute Node (Chen's Notation: Ellipse)
 */
export const AttributeNode = memo(({ data, selected }: NodeProps<ERNodeData>) => {
  const handleLabelChange = (newLabel: string) => {
    if (data.onLabelChange) {
      data.onLabelChange(newLabel);
    }
  };

  return (
    <div className={`relative px-3 py-2 shadow-sm bg-white border border-slate-400 rounded-[50%] min-w-[120px] h-[60px] text-center transition-all flex items-center justify-center ${selected ? 'border-green-500 ring-2 ring-green-200' : ''}`}>
      <FloatingHandle />
      <FloatingTargetHandle />
      <EditableText
        value={data.label}
        onChange={handleLabelChange}
        className={`text-xs text-slate-700 select-none ${data.isPrimaryKey ? 'underline font-bold decoration-2 underline-offset-2' : ''}`}
        placeholder="属性名称"
      />
    </div>
  );
});

/**
 * Relationship Node (Chen's Notation: Diamond)
 */
export const RelationshipNode = memo(({ data, selected }: NodeProps<ERNodeData>) => {
  const handleLabelChange = (newLabel: string) => {
    if (data.onLabelChange) {
      data.onLabelChange(newLabel);
    }
  };

  return (
    <div className="relative w-16 h-16 flex items-center justify-center">
       <div className={`absolute inset-0 transform rotate-45 bg-orange-50 border-2 shadow-md transition-all ${selected ? 'border-orange-600 ring-2 ring-orange-200' : 'border-orange-500'}`}></div>
       <div className="relative z-10 text-[10px] font-semibold text-orange-900 text-center max-w-[60px] leading-tight select-none pointer-events-auto">
         <EditableText
           value={data.label}
           onChange={handleLabelChange}
           className="text-[10px] font-semibold text-orange-900"
           placeholder="关系"
         />
       </div>
       <FloatingHandle />
       <FloatingTargetHandle />
    </div>
  );
});

/**
 * Cardinality Label Node - 可拖拽的基数标签
 */
export const CardinalityNode = memo(({ data, selected }: NodeProps<ERNodeData>) => {
  const handleLabelChange = (newLabel: string) => {
    if (data.onLabelChange) {
      data.onLabelChange(newLabel);
    }
  };

  return (
    <div className={`relative bg-white border border-orange-400 rounded-full px-2 py-1 text-[10px] font-bold text-orange-700 shadow-sm cursor-move transition-all ${selected ? 'ring-2 ring-orange-300 border-orange-600' : ''}`}>
      <EditableText
        value={data.label}
        onChange={handleLabelChange}
        className="text-[10px] font-bold text-orange-700"
        placeholder="基数"
      />
    </div>
  );
});
