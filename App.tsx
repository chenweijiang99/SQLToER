import React, { useCallback, useState, useRef, useMemo, useEffect } from 'react';
import ReactFlow, {
  Background,
  Controls,
  useNodesState,
  useEdgesState,
  addEdge,
  Connection,
  NodeTypes,
  EdgeTypes,
  ReactFlowProvider,
  useReactFlow,
  Node,
  Edge
} from 'reactflow';
import { Database, ArrowRightLeft } from 'lucide-react';

import { EntityNode, AttributeNode, RelationshipNode, CardinalityNode } from './components/CustomNodes';
import { FloatingEdge } from './components/FloatingEdge';
import { Toolbar } from './components/Toolbar';
import { parseSQL } from './utils/sqlParser';
import { getLayoutedElements } from './utils/layout';
import { NodeType, ParsedTable } from './types';

const nodeTypes: NodeTypes = {
  [NodeType.ENTITY]: EntityNode,
  [NodeType.ATTRIBUTE]: AttributeNode,
  [NodeType.RELATIONSHIP]: RelationshipNode,
  [NodeType.CARDINALITY]: CardinalityNode,
};

const edgeTypes: EdgeTypes = {
  floating: FloatingEdge,
};

const INITIAL_SQL = `
CREATE TABLE Users (
  id INT PRIMARY KEY COMMENT '用户ID',
  username VARCHAR(50) COMMENT '用户名',
  email VARCHAR(100) COMMENT '邮箱'
) COMMENT '用户表';

CREATE TABLE Orders (
  id INT PRIMARY KEY COMMENT '订单ID',
  user_id INT COMMENT '关联用户',
  amount DECIMAL(10,2) COMMENT '金额',
  FOREIGN KEY (user_id) REFERENCES Users(id)
) COMMENT '订单表';

CREATE TABLE UserProfiles (
  user_id INT PRIMARY KEY COMMENT '用户ID',
  full_name VARCHAR(100) COMMENT '全名',
  phone VARCHAR(20) COMMENT '电话',
  FOREIGN KEY (user_id) REFERENCES Users(id)
) COMMENT '用户资料表';

CREATE TABLE Products (
  id INT PRIMARY KEY COMMENT '商品ID',
  name VARCHAR(100) COMMENT '商品名称',
  price DECIMAL(10,2) COMMENT '价格'
) COMMENT '商品表';

CREATE TABLE OrderItems (
  id INT PRIMARY KEY COMMENT '订单项ID',
  order_id INT COMMENT '订单ID',
  product_id INT COMMENT '商品ID',
  quantity INT COMMENT '数量',
  FOREIGN KEY (order_id) REFERENCES Orders(id),
  FOREIGN KEY (product_id) REFERENCES Products(id)
) COMMENT '订单项表';
`;

function FlowEditor() {
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [sqlInput, setSqlInput] = useState(INITIAL_SQL);
  const [showSqlPanel, setShowSqlPanel] = useState(true);
  const [parsedData, setParsedData] = useState<ParsedTable[]>([]);

  // Visibility State
  const [showAttributes, setShowAttributes] = useState(true);
  const [showRelationships, setShowRelationships] = useState(true);

  // Selection State
  const [selectedNodes, setSelectedNodes] = useState<string[]>([]);
  const [selectionBox, setSelectionBox] = useState<{
    startX: number;
    startY: number;
    endX: number;
    endY: number;
    isSelecting: boolean;
  } | null>(null);

  // Dragging Refs
  const dragRef = useRef<{
      nodeId: string;
      startPos: { x: number; y: number };
      followers: Record<string, { x: number; y: number }>; // 改名为更通用的followers
  } | null>(null);

  // Selection Refs
  const reactFlowWrapper = useRef<HTMLDivElement>(null);

  const { fitView, getNodes, getEdges, setNodes: setReactFlowNodes, setEdges: setReactFlowEdges, screenToFlowPosition } = useReactFlow();

  const onConnect = useCallback(
    (params: Connection) => setEdges((eds) => addEdge({ ...params, type: 'floating' }, eds)),
    [setEdges]
  );

  // 磁吸对齐功能
  const magneticSnap = useCallback((position: { x: number; y: number }, nodeWidth: number, nodeHeight: number, allNodes: Node[]) => {
    const SNAP_THRESHOLD = 10;
    let snappedX = position.x;
    let snappedY = position.y;

    const centerX = position.x + nodeWidth / 2;
    const centerY = position.y + nodeHeight / 2;
    const right = position.x + nodeWidth;
    const bottom = position.y + nodeHeight;

    allNodes.forEach((node) => {
      const nodeWidth2 = node.width || (node.type === NodeType.ENTITY ? 160 :
                                       node.type === NodeType.ATTRIBUTE ? 120 :
                                       node.type === NodeType.RELATIONSHIP ? 64 : 30);
      const nodeHeight2 = node.height || (node.type === NodeType.ENTITY ? 50 :
                                         node.type === NodeType.ATTRIBUTE ? 60 :
                                         node.type === NodeType.RELATIONSHIP ? 64 : 20);

      const nodeCenterX = node.position.x + nodeWidth2 / 2;
      const nodeCenterY = node.position.y + nodeHeight2 / 2;
      const nodeRight = node.position.x + nodeWidth2;
      const nodeBottom = node.position.y + nodeHeight2;

      // X轴对齐
      if (Math.abs(centerX - nodeCenterX) < SNAP_THRESHOLD) {
        snappedX = nodeCenterX - nodeWidth / 2;
      } else if (Math.abs(position.x - node.position.x) < SNAP_THRESHOLD) {
        snappedX = node.position.x;
      } else if (Math.abs(right - nodeRight) < SNAP_THRESHOLD) {
        snappedX = nodeRight - nodeWidth;
      }

      // Y轴对齐
      if (Math.abs(centerY - nodeCenterY) < SNAP_THRESHOLD) {
        snappedY = nodeCenterY - nodeHeight / 2;
      } else if (Math.abs(position.y - node.position.y) < SNAP_THRESHOLD) {
        snappedY = node.position.y;
      } else if (Math.abs(bottom - nodeBottom) < SNAP_THRESHOLD) {
        snappedY = nodeBottom - nodeHeight;
      }
    });

    return { x: snappedX, y: snappedY };
  }, []);

  // --- Dragging Logic for Followers (Attributes and Cardinality Labels) ---
  const onNodeDragStart = (_: React.MouseEvent, node: Node) => {
    let followerIds: string[] = [];

    if (node.type === NodeType.ENTITY) {
        // Find connected attributes
        followerIds = edges
            .filter(e => e.source === node.id || e.target === node.id)
            .map(e => (e.source === node.id ? e.target : e.source))
            .filter(id => nodes.find(n => n.id === id)?.type === NodeType.ATTRIBUTE);
    } else if (node.type === NodeType.RELATIONSHIP) {
        // Find connected cardinality labels
        // Cardinality IDs format: card-source-{relationId} or card-target-{relationId}
        followerIds = nodes
            .filter(n => n.type === NodeType.CARDINALITY)
            .filter(n => n.id.endsWith(node.id)) // More precise matching
            .map(n => n.id);
    }

    if (followerIds.length > 0) {
        // Snapshot their positions
        const followerSnapshots = followerIds.reduce((acc, id) => {
            const n = nodes.find(n => n.id === id);
            if (n) acc[id] = { ...n.position };
            return acc;
        }, {} as Record<string, {x: number, y: number}>);

        dragRef.current = {
            nodeId: node.id,
            startPos: { ...node.position },
            followers: followerSnapshots
        };
    } else {
        dragRef.current = null;
    }
  };

  const onNodeDrag = (_: React.MouseEvent, node: Node) => {
    if (dragRef.current && dragRef.current.nodeId === node.id) {
        // 应用磁吸对齐
        const nodeWidth = node.width || (node.type === NodeType.ENTITY ? 160 :
                                        node.type === NodeType.ATTRIBUTE ? 120 :
                                        node.type === NodeType.RELATIONSHIP ? 64 : 30);
        const nodeHeight = node.height || (node.type === NodeType.ENTITY ? 50 :
                                          node.type === NodeType.ATTRIBUTE ? 60 :
                                          node.type === NodeType.RELATIONSHIP ? 64 : 20);

        const otherNodes = nodes.filter(n => n.id !== node.id && !dragRef.current?.followers[n.id]);
        const snappedPosition = magneticSnap(node.position, nodeWidth, nodeHeight, otherNodes);

        setNodes(nds => nds.map(n => {
            if (n.id === node.id) {
                return {
                    ...n,
                    position: snappedPosition
                };
            } else if (dragRef.current?.followers[n.id]) {
                const start = dragRef.current.followers[n.id];
                const adjustedDx = snappedPosition.x - dragRef.current.startPos.x;
                const adjustedDy = snappedPosition.y - dragRef.current.startPos.y;
                return {
                    ...n,
                    position: {
                        x: start.x + adjustedDx,
                        y: start.y + adjustedDy
                    }
                };
            }
            return n;
        }));
    }
  };

  // 拖拽结束时清理状态
  const onNodeDragStop = useCallback(() => {
    dragRef.current = null;
  }, []);

  // --- Selection Box Logic ---
  // 计算选择框内的节点
  const calculateNodesInSelection = useCallback(() => {
    if (!selectionBox || !reactFlowWrapper.current) return [];

    // 转换选择框坐标到流程图坐标系
    const startFlow = screenToFlowPosition({
      x: Math.min(selectionBox.startX, selectionBox.endX),
      y: Math.min(selectionBox.startY, selectionBox.endY)
    });

    const endFlow = screenToFlowPosition({
      x: Math.max(selectionBox.startX, selectionBox.endX),
      y: Math.max(selectionBox.startY, selectionBox.endY)
    });

    // 直接使用 nodes 并进行过滤，而不是依赖 visibleNodes
    return nodes.filter(node => {
      // 首先检查节点是否可见
      if (!showAttributes && node.type === NodeType.ATTRIBUTE) return false;
      if (!showRelationships && (node.type === NodeType.RELATIONSHIP || node.type === NodeType.CARDINALITY)) return false;

      const nodeWidth = node.width || (node.type === NodeType.ENTITY ? 160 :
                                      node.type === NodeType.ATTRIBUTE ? 120 :
                                      node.type === NodeType.RELATIONSHIP ? 64 : 30);
      const nodeHeight = node.height || (node.type === NodeType.ENTITY ? 50 :
                                        node.type === NodeType.ATTRIBUTE ? 60 :
                                        node.type === NodeType.RELATIONSHIP ? 64 : 20);

      const nodeRight = node.position.x + nodeWidth;
      const nodeBottom = node.position.y + nodeHeight;

      // 检查节点是否与选择框相交
      return !(node.position.x > endFlow.x ||
               nodeRight < startFlow.x ||
               node.position.y > endFlow.y ||
               nodeBottom < startFlow.y);
    }).map(node => node.id);
  }, [selectionBox, nodes, showAttributes, showRelationships, screenToFlowPosition]);

  const onSelectionStart = useCallback((event: React.MouseEvent) => {
    // 检查是否点击在空白区域（不是节点或其他UI元素）
    const target = event.target as HTMLElement;
    const isEmptyArea = target.classList.contains('react-flow__pane') ||
                       target.classList.contains('react-flow__renderer') ||
                       target.closest('.react-flow__pane');

    if (isEmptyArea) {
      const rect = reactFlowWrapper.current?.getBoundingClientRect();
      if (rect) {
        const startX = event.clientX - rect.left;
        const startY = event.clientY - rect.top;

        setSelectionBox({
          startX,
          startY,
          endX: startX,
          endY: startY,
          isSelecting: true
        });
      }
    }
  }, []);

  const onSelectionMove = useCallback((event: React.MouseEvent) => {
    if (selectionBox?.isSelecting) {
      const rect = reactFlowWrapper.current?.getBoundingClientRect();
      if (rect) {
        const endX = event.clientX - rect.left;
        const endY = event.clientY - rect.top;

        setSelectionBox(prev => prev ? {
          ...prev,
          endX,
          endY
        } : null);
      }
    }
  }, [selectionBox?.isSelecting]);

  const onSelectionEnd = useCallback((event: React.MouseEvent) => {
    if (selectionBox?.isSelecting) {
      // 计算选择框内的节点
      const selectedNodeIds = calculateNodesInSelection();

      if (event.ctrlKey || event.metaKey) {
        // Ctrl/Cmd + 拖拽：累加选择
        setSelectedNodes(prev => {
          const newSelection = [...prev];
          selectedNodeIds.forEach(id => {
            if (!newSelection.includes(id)) {
              newSelection.push(id);
            }
          });
          return newSelection;
        });
      } else {
        // 普通拖拽：替换选择
        setSelectedNodes(selectedNodeIds);
      }

      // 清除选择框
      setSelectionBox(null);
    }
  }, [selectionBox, calculateNodesInSelection]);

  // 点击空白区域取消选择
  const onPaneClick = useCallback(() => {
    setSelectedNodes([]);
  }, []);

  // 点击节点时的选择逻辑
  const onNodeClick = useCallback((event: React.MouseEvent, node: Node) => {
    event.stopPropagation();

    if (event.ctrlKey || event.metaKey) {
      // Ctrl/Cmd + 点击：切换选择状态
      setSelectedNodes(prev =>
        prev.includes(node.id)
          ? prev.filter(id => id !== node.id)
          : [...prev, node.id]
      );
    } else {
      // 普通点击：单选
      setSelectedNodes([node.id]);
    }
  }, []);

  // ReactFlow的删除回调：完整的级联删除逻辑
  const onNodesDelete = useCallback((deletedNodes: Node[]) => {
    console.log('=== ReactFlow删除回调被调用 ===');
    console.log('要删除的节点:', deletedNodes.map(n => ({ id: n.id, type: n.type })));

    const allNodesToDelete = new Set(deletedNodes.map(n => n.id));

    // 遍历要删除的节点，处理级联删除
    deletedNodes.forEach(node => {
      if (node.type === NodeType.RELATIONSHIP) {
        // 删除关系节点时，删除对应的基数节点
        const sourceCardinalityId = `card-source-${node.id}`;
        const targetCardinalityId = `card-target-${node.id}`;

        console.log('删除关系节点:', node.id);
        console.log('查找基数节点:', sourceCardinalityId, targetCardinalityId);

        // 检查这些基数节点是否存在，如果存在则加入删除列表
        const sourceCardNode = nodes.find(n => n.id === sourceCardinalityId);
        const targetCardNode = nodes.find(n => n.id === targetCardinalityId);

        if (sourceCardNode) {
          console.log('找到源端基数节点:', sourceCardinalityId);
          allNodesToDelete.add(sourceCardinalityId);
        }

        if (targetCardNode) {
          console.log('找到目标端基数节点:', targetCardinalityId);
          allNodesToDelete.add(targetCardinalityId);
        }
      } else if (node.type === NodeType.ENTITY) {
        // 删除实体节点时，删除对应的属性节点
        console.log('删除实体节点:', node.id);

        // 找到连接到这个实体的所有边
        const connectedEdges = edges.filter(edge =>
          edge.source === node.id || edge.target === node.id
        );

        // 找到连接的属性节点
        connectedEdges.forEach(edge => {
          const connectedNodeId = edge.source === node.id ? edge.target : edge.source;
          const connectedNode = nodes.find(n => n.id === connectedNodeId);

          if (connectedNode?.type === NodeType.ATTRIBUTE) {
            console.log('找到要删除的属性节点:', connectedNodeId);
            allNodesToDelete.add(connectedNodeId);
          }
        });
      }
    });

    const finalNodesToDelete = Array.from(allNodesToDelete);
    console.log('最终要删除的节点:', finalNodesToDelete);

    // 删除节点和相关边
    setNodes(prev => prev.filter(node => !finalNodesToDelete.includes(node.id)));
    setEdges(prev => prev.filter(edge =>
      !finalNodesToDelete.includes(edge.source) && !finalNodesToDelete.includes(edge.target)
    ));
  }, [nodes, edges, setNodes, setEdges]);

  // 级联删除函数：完整的级联删除逻辑（用于按钮删除）
  const cascadeDeleteNodes = useCallback((nodeIdsToDelete: string[]) => {
    console.log('=== 级联删除函数被调用 ===');
    console.log('要删除的节点ID:', nodeIdsToDelete);

    const allNodesToDelete = new Set(nodeIdsToDelete);

    // 遍历要删除的节点，处理级联删除
    nodeIdsToDelete.forEach(nodeId => {
      const node = nodes.find(n => n.id === nodeId);
      console.log(`检查节点 ${nodeId}:`, node ? `类型=${node.type}` : '未找到');

      if (node?.type === NodeType.RELATIONSHIP) {
        // 删除关系节点时，删除对应的基数节点
        const sourceCardinalityId = `card-source-${nodeId}`;
        const targetCardinalityId = `card-target-${nodeId}`;

        console.log('删除关系节点:', nodeId);
        console.log('查找基数节点:', sourceCardinalityId, targetCardinalityId);

        // 检查这些基数节点是否存在，如果存在则加入删除列表
        const sourceCardNode = nodes.find(n => n.id === sourceCardinalityId);
        const targetCardNode = nodes.find(n => n.id === targetCardinalityId);

        if (sourceCardNode) {
          console.log('找到源端基数节点:', sourceCardinalityId);
          allNodesToDelete.add(sourceCardinalityId);
        }

        if (targetCardNode) {
          console.log('找到目标端基数节点:', targetCardinalityId);
          allNodesToDelete.add(targetCardinalityId);
        }
      } else if (node?.type === NodeType.ENTITY) {
        // 删除实体节点时，删除对应的属性节点
        console.log('删除实体节点:', nodeId);

        // 找到连接到这个实体的所有边
        const connectedEdges = edges.filter(edge =>
          edge.source === nodeId || edge.target === nodeId
        );

        // 找到连接的属性节点
        connectedEdges.forEach(edge => {
          const connectedNodeId = edge.source === nodeId ? edge.target : edge.source;
          const connectedNode = nodes.find(n => n.id === connectedNodeId);

          if (connectedNode?.type === NodeType.ATTRIBUTE) {
            console.log('找到要删除的属性节点:', connectedNodeId);
            allNodesToDelete.add(connectedNodeId);
          }
        });
      }
    });

    const finalNodesToDelete = Array.from(allNodesToDelete);
    console.log('最终要删除的节点:', finalNodesToDelete);

    // 删除节点和相关边
    setNodes(prev => prev.filter(node => !finalNodesToDelete.includes(node.id)));
    setEdges(prev => prev.filter(edge =>
      !finalNodesToDelete.includes(edge.source) && !finalNodesToDelete.includes(edge.target)
    ));
  }, [nodes, edges, setNodes, setEdges]);

  // 键盘快捷键支持
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Delete' && selectedNodes.length > 0) {
        // 使用级联删除函数
        cascadeDeleteNodes(selectedNodes);
        setSelectedNodes([]);
      } else if (event.key === 'Escape') {
        // 取消选择
        setSelectedNodes([]);
        setSelectionBox(null);
      } else if (event.key === 'a' && (event.ctrlKey || event.metaKey)) {
        // Ctrl/Cmd + A: 全选
        event.preventDefault();
        const allVisibleNodeIds = nodes.filter(node => {
          if (!showAttributes && node.type === NodeType.ATTRIBUTE) return false;
          if (!showRelationships && (node.type === NodeType.RELATIONSHIP || node.type === NodeType.CARDINALITY)) return false;
          return true;
        }).map(node => node.id);
        setSelectedNodes(allVisibleNodeIds);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [selectedNodes, nodes, showAttributes, showRelationships, setNodes, setEdges, cascadeDeleteNodes]);

  const handleGenerate = () => {
    try {
      const parsedTables = parseSQL(sqlInput);
      setParsedData(parsedTables);

      const newNodes: Node[] = [];
      const newEdges: Edge[] = [];
      const tableIdMap: Record<string, string> = {};

      parsedTables.forEach((table) => {
        tableIdMap[table.name.toLowerCase()] = table.id;

        const entityNodeId = `entity-${table.id}`;
        newNodes.push({
          id: entityNodeId,
          type: NodeType.ENTITY,
          data: {
            label: table.label,
            onLabelChange: (newLabel: string) => updateNodeLabel(entityNodeId, newLabel)
          },
          position: { x: 0, y: 0 },
        });

        table.columns.forEach((col) => {
          const attrNodeId = `attr-${col.id}`;
          newNodes.push({
            id: attrNodeId,
            type: NodeType.ATTRIBUTE,
            data: {
              label: col.label,
              isPrimaryKey: col.isPrimaryKey,
              onLabelChange: (newLabel: string) => updateNodeLabel(attrNodeId, newLabel)
            },
            position: { x: 0, y: 0 },
          });

          newEdges.push({
            id: `e-${entityNodeId}-${attrNodeId}`,
            source: entityNodeId,
            target: attrNodeId,
            type: 'floating',
            style: { stroke: '#64748b' },
          });
        });
      });

      parsedTables.forEach((table) => {
        table.foreignKeys.forEach((fk, fkIndex) => {
          const sourceEntityId = `entity-${table.id}`;
          const targetTableId = tableIdMap[fk.targetTable.toLowerCase()];

          if (!targetTableId) return;

          const targetEntityId = `entity-${targetTableId}`;
          const relNodeId = `rel-${table.id}-${targetTableId}-${fkIndex}`;

          // 简单的关系基数判断
          const sourceCol = table.columns.find(c => c.name === fk.sourceColumn);
          const isOneToOne = sourceCol?.isPrimaryKey;

          // 创建关系节点（不再包含基数标签）
          newNodes.push({
            id: relNodeId,
            type: NodeType.RELATIONSHIP,
            data: {
              label: '关联',
              onLabelChange: (newLabel: string) => updateNodeLabel(relNodeId, newLabel)
            },
            position: { x: 0, y: 0 },
          });

          // 创建源端基数标签节点
          const sourceCardinalityId = `card-source-${relNodeId}`;
          const sourceCardinality = isOneToOne ? '1' : 'n';
          newNodes.push({
            id: sourceCardinalityId,
            type: NodeType.CARDINALITY,
            data: {
              label: sourceCardinality,
              onLabelChange: (newLabel: string) => updateNodeLabel(sourceCardinalityId, newLabel)
            },
            position: { x: 0, y: 0 },
          });

          // 创建目标端基数标签节点
          const targetCardinalityId = `card-target-${relNodeId}`;
          const targetCardinality = '1';
          newNodes.push({
            id: targetCardinalityId,
            type: NodeType.CARDINALITY,
            data: {
              label: targetCardinality,
              onLabelChange: (newLabel: string) => updateNodeLabel(targetCardinalityId, newLabel)
            },
            position: { x: 0, y: 0 },
          });

          // 创建连接线
          newEdges.push({
            id: `link-${sourceEntityId}-${relNodeId}`,
            source: sourceEntityId,
            target: relNodeId,
            type: 'floating',
            style: { stroke: '#f97316', strokeWidth: 2 },
          });

          newEdges.push({
            id: `link-${relNodeId}-${targetEntityId}`,
            source: relNodeId,
            target: targetEntityId,
            type: 'floating',
            style: { stroke: '#f97316', strokeWidth: 2 },
          });
        });
      });

      setNodes(newNodes);
      setEdges(newEdges);

      setTimeout(() => handleLayout(newNodes, newEdges), 50);

    } catch (error) {
      alert("解析SQL出错，请检查语法。");
      console.error(error);
    }
  };

  // 更新节点标签的函数
  const updateNodeLabel = useCallback((nodeId: string, newLabel: string) => {
    setNodes((nds) =>
      nds.map((node) => {
        if (node.id === nodeId) {
          return {
            ...node,
            data: {
              ...node.data,
              label: newLabel,
            },
          };
        }
        return node;
      })
    );
  }, [setNodes]);

  const handleLayout = (currentNodes = getNodes(), currentEdges = getEdges()) => {
    const { nodes: layoutedNodes, edges: layoutedEdges } = getLayoutedElements(
      currentNodes,
      currentEdges
    );
    setReactFlowNodes([...layoutedNodes]);
    setReactFlowEdges([...layoutedEdges]);
    setTimeout(() => fitView({ padding: 0.2 }), 100);
  };

  const handleClear = () => {
    if (confirm('确定要清空画布吗？')) {
      setNodes([]);
      setEdges([]);
      setParsedData([]);
    }
  };

  // --- Filtering Logic ---
  const visibleNodes = useMemo(() => {
    return nodes.filter(node => {
      if (!showAttributes && node.type === NodeType.ATTRIBUTE) return false;
      if (!showRelationships && (node.type === NodeType.RELATIONSHIP || node.type === NodeType.CARDINALITY)) return false;
      return true;
    }).map(node => ({
      ...node,
      selected: selectedNodes.includes(node.id),
      style: {
        ...node.style,
        ...(selectedNodes.includes(node.id) ? {
          boxShadow: '0 0 0 2px #3b82f6',
          zIndex: 1000
        } : {})
      }
    }));
  }, [nodes, showAttributes, showRelationships, selectedNodes]);

  const visibleEdges = useMemo(() => {
    const visibleNodeIds = new Set(visibleNodes.map(n => n.id));
    return edges.filter(edge => {
        return visibleNodeIds.has(edge.source) && visibleNodeIds.has(edge.target);
    });
  }, [edges, visibleNodes]);

  return (
    <div className="flex h-screen w-full bg-slate-50">
      <div
        className={`${showSqlPanel ? 'w-1/3 min-w-[350px]' : 'w-0 overflow-hidden'} transition-all duration-300 bg-white border-r border-slate-200 flex flex-col shadow-lg z-20`}
      >
        <div className="p-4 border-b border-slate-100 flex justify-between items-center bg-slate-50">
          <h2 className="font-bold text-slate-700 flex items-center gap-2">
            <Database size={18} />
            SQL 输入
          </h2>
          <span className="text-xs text-slate-500">支持 MySQL/PostgreSQL 语法</span>
        </div>

        <div className="flex-1 p-0 relative">
          <textarea
            className="w-full h-full p-4 resize-none focus:outline-none font-mono text-sm text-slate-600 bg-white"
            value={sqlInput}
            onChange={(e) => setSqlInput(e.target.value)}
            placeholder="在此粘贴 CREATE TABLE 语句..."
          />
        </div>

        <div className="p-4 border-t border-slate-100 bg-slate-50">
          <button
            onClick={handleGenerate}
            className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold shadow-md transition-all active:scale-95"
          >
            生成 ER 图
          </button>
          {/* <p className="text-xs text-slate-400 mt-2 text-center">优先使用 COMMENT 作为命名，否则使用字段名</p>
          <p className="text-xs text-slate-400 mt-1 text-center">💡 双击节点可编辑名称</p>
          <p className="text-xs text-slate-400 mt-1 text-center">🔢 基数标签可拖拽，跟随关系移动</p>
          <p className="text-xs text-slate-400 mt-1 text-center">📏 拖拽时支持磁吸对齐</p>
          <p className="text-xs text-slate-400 mt-1 text-center">🖱️ 拖拽画框多选，Ctrl+点击切换选择</p>
          <p className="text-xs text-slate-400 mt-1 text-center">⌨️ Delete删除，Escape取消，Ctrl+A全选</p> */}
        </div>
      </div>

      <div className="flex-1 relative h-full">
        <button
          onClick={() => setShowSqlPanel(!showSqlPanel)}
          className={`absolute top-1/2 -translate-y-1/2 z-30 bg-white border border-slate-200 p-1 shadow-md rounded-r-md text-slate-500 hover:text-blue-600 transition-all ${showSqlPanel ? 'left-0' : 'left-0 rounded-l-none'}`}
          title={showSqlPanel ? "隐藏侧边栏" : "显示侧边栏"}
        >
          <ArrowRightLeft size={16} />
        </button>

        <div
          ref={reactFlowWrapper}
          className="w-full h-full"
          onMouseDown={onSelectionStart}
          onMouseMove={onSelectionMove}
          onMouseUp={onSelectionEnd}
        >
          <ReactFlow
            nodes={visibleNodes}
            edges={visibleEdges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onNodeDragStart={onNodeDragStart}
            onNodeDrag={onNodeDrag}
            onNodeDragStop={onNodeDragStop}
            onNodeClick={onNodeClick}
            onPaneClick={onPaneClick}
            onNodesDelete={onNodesDelete}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            fitView
            className="bg-slate-50"
            minZoom={0.1}
          >
            <Background gap={20} color="#e2e8f0" />
            <Controls />
          </ReactFlow>

          {/* Selection Box */}
          {selectionBox?.isSelecting && (
            <div
              className="absolute border-2 border-blue-500 bg-blue-100 bg-opacity-20 pointer-events-none z-50"
              style={{
                left: Math.min(selectionBox.startX, selectionBox.endX),
                top: Math.min(selectionBox.startY, selectionBox.endY),
                width: Math.abs(selectionBox.endX - selectionBox.startX),
                height: Math.abs(selectionBox.endY - selectionBox.startY),
              }}
            />
          )}
        </div>

        {/* Selection Status Bar */}
        {selectedNodes.length > 0 && (
          <div className="absolute bottom-4 left-1/2 transform -translate-x-1/2 bg-white border border-slate-200 rounded-lg px-4 py-2 shadow-lg z-40 flex items-center gap-3">
            <span className="text-sm text-slate-600">
              已选择 {selectedNodes.length} 个节点
            </span>
            <div className="flex gap-2">
              <button
                onClick={() => setSelectedNodes([])}
                className="text-xs px-2 py-1 bg-slate-100 hover:bg-slate-200 rounded text-slate-600 transition-colors"
              >
                取消选择
              </button>
              <button
                onClick={() => {
                  // 使用级联删除函数
                  cascadeDeleteNodes(selectedNodes);
                  setSelectedNodes([]);
                }}
                className="text-xs px-2 py-1 bg-red-100 hover:bg-red-200 rounded text-red-600 transition-colors"
              >
                删除选中
              </button>
            </div>
          </div>
        )}

        <Toolbar
          onAutoLayout={() => handleLayout()}
          onClear={handleClear}
          showAttributes={showAttributes}
          setShowAttributes={setShowAttributes}
          showRelationships={showRelationships}
          setShowRelationships={setShowRelationships}
        />
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ReactFlowProvider>
      <FlowEditor />
    </ReactFlowProvider>
  );
}