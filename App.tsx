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
import { Database, ArrowRightLeft, Edit3, GitBranch } from 'lucide-react';

import { EntityNode, AttributeNode, RelationshipNode, CardinalityNode } from './components/CustomNodes';
import { ActorNode, UseCaseNode, BoundaryNode } from './components/UseCaseNodes';
import { FloatingEdge } from './components/FloatingEdge';
import { Toolbar } from './components/Toolbar';
import EntityEditor from './components/EntityEditor';
import RelationshipEditor, { Relationship } from './components/RelationshipEditor';
import ExportDialog from './components/ExportDialog';
import { UseCaseEditor } from './components/UseCaseEditor';
import { parseSQL } from './utils/sqlParser';
import { getLayoutedElements } from './utils/layout';
import { NodeType, ParsedTable } from './types';
import { Actor, UseCaseNodeType, ManualRelationship } from './types/usecase';

// 历史记录相关类型和常量
interface HistoryState {
  nodes: Node[];
  edges: Edge[];
}
const MAX_HISTORY_SIZE = 50;

const nodeTypes: NodeTypes = {
  [NodeType.ENTITY]: EntityNode,
  [NodeType.ATTRIBUTE]: AttributeNode,
  [NodeType.RELATIONSHIP]: RelationshipNode,
  [NodeType.CARDINALITY]: CardinalityNode,
  [UseCaseNodeType.ACTOR]: ActorNode,
  [UseCaseNodeType.USECASE]: UseCaseNode,
  [UseCaseNodeType.BOUNDARY]: BoundaryNode,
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

// 根据关系类型获取边的样式（提取为独立函数以便在 onConnect 中使用）
const getEdgeStyleForRelationship = (type: string) => {
  switch (type) {
    case 'include':
      return {
        style: { stroke: '#000000', strokeWidth: 2, strokeDasharray: '5,5' },
        markerEnd: { type: 'arrowclosed', color: '#000000' },
        label: '<<include>>',
        labelStyle: { fontSize: 10, fill: '#666', background: '#fff', padding: '2px 4px' },
        labelBgStyle: { fill: '#fff', fillOpacity: 0.8 },
      };
    case 'extend':
      return {
        style: { stroke: '#000000', strokeWidth: 2, strokeDasharray: '5,5' },
        markerEnd: { type: 'arrowclosed', color: '#000000' },
        label: '<<extend>>',
        labelStyle: { fontSize: 10, fill: '#666', background: '#fff', padding: '2px 4px' },
        labelBgStyle: { fill: '#fff', fillOpacity: 0.8 },
      };
    case 'generalization':
      return {
        style: { stroke: '#000000', strokeWidth: 2 },
        markerEnd: 'hollow-arrow',
      };
    case 'association':
    default:
      return {
        style: { stroke: '#000000', strokeWidth: 2 },
        markerEnd: { type: 'arrowclosed', color: '#000000' },
      };
  }
};

function FlowEditor() {
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [sqlInput, setSqlInput] = useState(INITIAL_SQL);
  const [showSqlPanel, setShowSqlPanel] = useState(true);
  const [parsedData, setParsedData] = useState<ParsedTable[]>([]);

  // 图表类型状态
  const [diagramType, setDiagramType] = useState<'er' | 'usecase'>('er');

  // 历史记录状态
  const [history, setHistory] = useState<HistoryState[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const historyIndexRef = useRef(-1);
  const isUndoRedoRef = useRef(false);
  const lastSavedStateRef = useRef<string>('');

  // 编辑模式状态
  const [editMode, setEditMode] = useState<'sql' | 'manual'>('sql');
  const [manualEntities, setManualEntities] = useState<ParsedTable[]>([]);
  const [manualRelationships, setManualRelationships] = useState<Relationship[]>([]);
  const [activeTab, setActiveTab] = useState<'entities' | 'relationships'>('entities');

  // 用例图状态
  const [useCaseActors, setUseCaseActors] = useState<Actor[]>([]);
  const [useCaseManualRelationships, setUseCaseManualRelationships] = useState<ManualRelationship[]>([]);
  const [isUseCaseGenerated, setIsUseCaseGenerated] = useState(false); // 跟踪是否已生成用例图

  // 关系选择器状态（用于编辑边的关系类型）
  const [showRelationshipSelector, setShowRelationshipSelector] = useState(false);
  const [editingEdge, setEditingEdge] = useState<string | null>(null);

  // Visibility State
  const [showAttributes, setShowAttributes] = useState(true);
  const [showRelationships, setShowRelationships] = useState(true);

  // Export Dialog State
  const [showExportDialog, setShowExportDialog] = useState(false);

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
    (params: Connection) => {
      if (diagramType === 'usecase' && params.source && params.target) {
        // 用例图：保存到手动关系状态，触发自动重新生成
        const newRelationship: ManualRelationship = {
          id: `manual-rel-${Date.now()}`,
          sourceId: params.source,
          targetId: params.target,
          relationshipType: 'association'
        };
        setUseCaseManualRelationships(prev => [...prev, newRelationship]);
      } else {
        // ER图：直接添加边
        const newEdge = {
          ...params,
          type: 'floating',
          id: `edge-${params.source}-${params.target}-${Date.now()}`,
        };
        setEdges((eds) => addEdge(newEdge, eds));
      }
    },
    [setEdges, diagramType, setUseCaseManualRelationships]
  );

  // 保存历史记录（自动监听变化，但移动元素时不保存）
  const saveToHistory = useCallback((currentNodes: Node[], currentEdges: Edge[]) => {
    if (isUndoRedoRef.current) {
      isUndoRedoRef.current = false;
      return;
    }

    // 只比较节点ID、边ID和节点数据（不比较位置），用于判断结构是否变化
    const stateKey = JSON.stringify({
      nodeIds: currentNodes.map(n => n.id).sort(),
      edgeIds: currentEdges.map(e => e.id).sort(),
      nodeData: currentNodes.map(n => ({ id: n.id, data: n.data }))
    });

    // 如果结构没有变化，不保存
    if (stateKey === lastSavedStateRef.current) {
      return;
    }

    lastSavedStateRef.current = stateKey;

    const newState: HistoryState = {
      nodes: JSON.parse(JSON.stringify(currentNodes)),
      edges: JSON.parse(JSON.stringify(currentEdges))
    };

    setHistory(prev => {
      // 如果当前不在历史末尾，截断后面的历史
      const newHistory = prev.slice(0, historyIndexRef.current + 1);
      newHistory.push(newState);

      // 限制历史记录大小
      if (newHistory.length > MAX_HISTORY_SIZE) {
        return newHistory.slice(-MAX_HISTORY_SIZE);
      }
      return newHistory;
    });

    const newIndex = Math.min(historyIndexRef.current + 1, MAX_HISTORY_SIZE - 1);
    historyIndexRef.current = newIndex;
    setHistoryIndex(newIndex);
  }, []);

  // 撤销
  const handleUndo = useCallback(() => {
    if (historyIndexRef.current <= 0) return;

    setHistory(prev => {
      const newIndex = historyIndexRef.current - 1;
      const previousState = prev[newIndex];

      if (previousState) {
        isUndoRedoRef.current = true;
        setNodes(previousState.nodes);
        setEdges(previousState.edges);
        historyIndexRef.current = newIndex;
        setHistoryIndex(newIndex);
      }
      return prev;
    });
  }, [setNodes, setEdges]);

  // 重做
  const handleRedo = useCallback(() => {
    setHistory(prev => {
      if (historyIndexRef.current >= prev.length - 1) return prev;

      const newIndex = historyIndexRef.current + 1;
      const nextState = prev[newIndex];

      if (nextState) {
        isUndoRedoRef.current = true;
        setNodes(nextState.nodes);
        setEdges(nextState.edges);
        historyIndexRef.current = newIndex;
        setHistoryIndex(newIndex);
      }
      return prev;
    });
  }, [setNodes, setEdges]);

  // 计算是否可以撤销/重做
  const canUndo = historyIndex > 0;
  const canRedo = historyIndex < history.length - 1;

  // 监听节点和边的变化，自动保存历史（移动元素时不保存）
  useEffect(() => {
    if (nodes.length > 0 || edges.length > 0) {
      saveToHistory(nodes, edges);
    }
  }, [nodes, edges, saveToHistory]);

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

    // 对于用例图节点，初始化 dragRef 但不需要 followers
    if (followerIds.length > 0 || node.type === UseCaseNodeType.ACTOR || node.type === UseCaseNodeType.USECASE || node.type === UseCaseNodeType.BOUNDARY) {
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
        const nodeWidth = node.width || (
          node.type === NodeType.ENTITY ? 160 :
          node.type === NodeType.ATTRIBUTE ? 120 :
          node.type === NodeType.RELATIONSHIP ? 64 :
          node.type === UseCaseNodeType.ACTOR ? 80 :
          node.type === UseCaseNodeType.USECASE ? 120 :
          node.type === UseCaseNodeType.BOUNDARY ? 400 :
          30
        );
        const nodeHeight = node.height || (
          node.type === NodeType.ENTITY ? 50 :
          node.type === NodeType.ATTRIBUTE ? 60 :
          node.type === NodeType.RELATIONSHIP ? 64 :
          node.type === UseCaseNodeType.ACTOR ? 80 :
          node.type === UseCaseNodeType.USECASE ? 40 :
          node.type === UseCaseNodeType.BOUNDARY ? 200 :
          20
        );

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

    // 检查是否点击了连接点
    const isHandle = target.classList.contains('react-flow__handle') ||
                     target.closest('.react-flow__handle');

    if (isHandle) {
      // 如果点击的是连接点，不启动选择框
      return;
    }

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

    // 计算删除后的新状态
    const newNodes = nodes.filter(node => !finalNodesToDelete.includes(node.id));
    const newEdges = edges.filter(edge =>
      !finalNodesToDelete.includes(edge.source) && !finalNodesToDelete.includes(edge.target)
    );

    // 删除节点和相关边
    setNodes(newNodes);
    setEdges(newEdges);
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

    // 计算删除后的新状态
    const newNodes = nodes.filter(node => !finalNodesToDelete.includes(node.id));
    const newEdges = edges.filter(edge =>
      !finalNodesToDelete.includes(edge.source) && !finalNodesToDelete.includes(edge.target)
    );

    // 删除节点和相关边
    setNodes(newNodes);
    setEdges(newEdges);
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
        // Ctrl/Cmd + A: 全选节点（但不拦截输入框的全选）
        const target = event.target as HTMLElement;
        const isInputElement = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable;

        if (!isInputElement) {
          event.preventDefault();
          const allVisibleNodeIds = nodes.filter(node => {
            if (!showAttributes && node.type === NodeType.ATTRIBUTE) return false;
            if (!showRelationships && (node.type === NodeType.RELATIONSHIP || node.type === NodeType.CARDINALITY)) return false;
            return true;
          }).map(node => node.id);
          setSelectedNodes(allVisibleNodeIds);
        }
      } else if (event.key === 'z' && (event.ctrlKey || event.metaKey) && !event.shiftKey) {
        // Ctrl/Cmd + Z: 撤销
        event.preventDefault();
        handleUndo();
      } else if ((event.key === 'y' && (event.ctrlKey || event.metaKey)) ||
                 (event.key === 'z' && (event.ctrlKey || event.metaKey) && event.shiftKey)) {
        // Ctrl/Cmd + Y 或 Ctrl/Cmd + Shift + Z: 重做
        event.preventDefault();
        handleRedo();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [selectedNodes, nodes, showAttributes, showRelationships, setNodes, setEdges, cascadeDeleteNodes, handleUndo, handleRedo]);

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
            style: { stroke: '#000000' },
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
            style: { stroke: '#000000', strokeWidth: 2 },
          });

          newEdges.push({
            id: `link-${relNodeId}-${targetEntityId}`,
            source: relNodeId,
            target: targetEntityId,
            type: 'floating',
            style: { stroke: '#000000', strokeWidth: 2 },
          });
        });
      });

      // 先进行布局计算，再设置节点和边
      const { nodes: layoutedNodes, edges: layoutedEdges } = getLayoutedElements(
        newNodes,
        newEdges
      );

      // 暂时禁用历史记录保存
      isUndoRedoRef.current = true;

      setNodes(layoutedNodes);
      setEdges(layoutedEdges);

      // 生成后保存初始历史状态
      setTimeout(() => {
        const initialState: HistoryState = {
          nodes: JSON.parse(JSON.stringify(layoutedNodes)),
          edges: JSON.parse(JSON.stringify(layoutedEdges))
        };
        setHistory([initialState]);
        setHistoryIndex(0);
        historyIndexRef.current = 0;

        const stateKey = JSON.stringify({
          nodeIds: layoutedNodes.map(n => n.id).sort(),
          edgeIds: layoutedEdges.map(e => e.id).sort(),
          nodeData: layoutedNodes.map(n => ({ id: n.id, data: n.data }))
        });
        lastSavedStateRef.current = stateKey;

        // 重新启用历史记录保存
        isUndoRedoRef.current = false;

        fitView({ padding: 0.2 });
      }, 100);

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

  // 从手动编辑生成 ER 图
  const handleGenerateFromManual = () => {
    if (manualEntities.length === 0) {
      alert('请先添加至少一个实体');
      return;
    }

    const newNodes: Node[] = [];
    const newEdges: Edge[] = [];

    // 创建实体和属性节点
    manualEntities.forEach((entity) => {
      const entityNodeId = `entity-${entity.id}`;
      newNodes.push({
        id: entityNodeId,
        type: NodeType.ENTITY,
        data: {
          label: entity.label,
          onLabelChange: (newLabel: string) => updateNodeLabel(entityNodeId, newLabel)
        },
        position: { x: 0, y: 0 },
      });

      entity.columns.forEach((col) => {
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
          id: `link-${entityNodeId}-${attrNodeId}`,
          source: entityNodeId,
          target: attrNodeId,
          type: 'floating',
          style: { stroke: '#000000' },
        });
      });
    });

    // 创建关系节点
    manualRelationships.forEach((rel, index) => {
      const sourceEntityId = `entity-${rel.sourceEntity}`;
      const targetEntityId = `entity-${rel.targetEntity}`;
      const relNodeId = `rel-manual-${rel.id}`;

      // 创建关系节点
      newNodes.push({
        id: relNodeId,
        type: NodeType.RELATIONSHIP,
        data: {
          label: rel.relationshipName,
          onLabelChange: (newLabel: string) => updateNodeLabel(relNodeId, newLabel)
        },
        position: { x: 0, y: 0 },
      });

      // 创建源端基数标签节点
      const sourceCardinalityId = `card-source-${relNodeId}`;
      newNodes.push({
        id: sourceCardinalityId,
        type: NodeType.CARDINALITY,
        data: {
          label: rel.sourceCardinality,
          onLabelChange: (newLabel: string) => updateNodeLabel(sourceCardinalityId, newLabel)
        },
        position: { x: 0, y: 0 },
      });

      // 创建目标端基数标签节点
      const targetCardinalityId = `card-target-${relNodeId}`;
      newNodes.push({
        id: targetCardinalityId,
        type: NodeType.CARDINALITY,
        data: {
          label: rel.targetCardinality,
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
        style: { stroke: '#000000', strokeWidth: 2 },
      });

      newEdges.push({
        id: `link-${relNodeId}-${targetEntityId}`,
        source: relNodeId,
        target: targetEntityId,
        type: 'floating',
        style: { stroke: '#000000', strokeWidth: 2 },
      });
    });

    // 先进行布局计算，再设置节点和边
    const { nodes: layoutedNodes, edges: layoutedEdges } = getLayoutedElements(
      newNodes,
      newEdges
    );

    // 暂时禁用历史记录保存
    isUndoRedoRef.current = true;

    setNodes(layoutedNodes);
    setEdges(layoutedEdges);
    setParsedData(manualEntities);

    // 生成后保存初始历史状态
    setTimeout(() => {
      const initialState: HistoryState = {
        nodes: JSON.parse(JSON.stringify(layoutedNodes)),
        edges: JSON.parse(JSON.stringify(layoutedEdges))
      };
      setHistory([initialState]);
      setHistoryIndex(0);
      historyIndexRef.current = 0;

      const stateKey = JSON.stringify({
        nodeIds: layoutedNodes.map(n => n.id).sort(),
        edgeIds: layoutedEdges.map(e => e.id).sort(),
        nodeData: layoutedNodes.map(n => ({ id: n.id, data: n.data }))
      });
      lastSavedStateRef.current = stateKey;

      // 重新启用历史记录保存
      isUndoRedoRef.current = false;

      fitView({ padding: 0.2 });
    }, 100);
  };

  // 从 SQL 解析结果同步到手动编辑
  const syncToManualEdit = useCallback(() => {
    if (parsedData.length > 0) {
      setManualEntities([...parsedData]);
      // 从外键关系生成关系数据
      const relationships: Relationship[] = [];
      parsedData.forEach((table) => {
        table.foreignKeys.forEach((fk, index) => {
          const targetTable = parsedData.find(t => t.name.toLowerCase() === fk.targetTable.toLowerCase());
          if (targetTable) {
            relationships.push({
              id: `rel-${table.id}-${targetTable.id}-${index}`,
              sourceEntity: table.id,
              targetEntity: targetTable.id,
              relationshipName: '关联',
              sourceCardinality: 'n',
              targetCardinality: '1'
            });
          }
        });
      });
      setManualRelationships(relationships);
    }
  }, [parsedData]);

  // 当解析数据变化时，同步到手动编辑
  useEffect(() => {
    syncToManualEdit();
  }, [parsedData, syncToManualEdit]);

  // 实时更新节点图 - 当手动编辑数据变化时
  useEffect(() => {
    // 只在手动编辑模式下且有数据时更新
    if (editMode !== 'manual') return;
    if (manualEntities.length === 0 && manualRelationships.length === 0) return;

    // 保存现有节点的位置
    const existingPositions: Record<string, { x: number; y: number }> = {};
    nodes.forEach(node => {
      existingPositions[node.id] = node.position;
    });

    const newNodes: Node[] = [];
    const newEdges: Edge[] = [];

    // 创建实体和属性节点
    manualEntities.forEach((entity) => {
      const entityNodeId = `entity-${entity.id}`;
      const existingPos = existingPositions[entityNodeId];

      newNodes.push({
        id: entityNodeId,
        type: NodeType.ENTITY,
        data: {
          label: entity.label,
          onLabelChange: (newLabel: string) => updateNodeLabel(entityNodeId, newLabel)
        },
        position: existingPos || { x: 0, y: 0 },
      });

      entity.columns.forEach((col) => {
        const attrNodeId = `attr-${col.id}`;
        const existingAttrPos = existingPositions[attrNodeId];

        newNodes.push({
          id: attrNodeId,
          type: NodeType.ATTRIBUTE,
          data: {
            label: col.label,
            isPrimaryKey: col.isPrimaryKey,
            onLabelChange: (newLabel: string) => updateNodeLabel(attrNodeId, newLabel)
          },
          position: existingAttrPos || { x: 0, y: 0 },
        });

        newEdges.push({
          id: `link-${entityNodeId}-${attrNodeId}`,
          source: entityNodeId,
          target: attrNodeId,
          type: 'floating',
          style: { stroke: '#000000' },
        });
      });
    });

    // 创建关系节点
    manualRelationships.forEach((rel) => {
      const sourceEntityId = `entity-${rel.sourceEntity}`;
      const targetEntityId = `entity-${rel.targetEntity}`;
      const relNodeId = `rel-manual-${rel.id}`;

      // 检查源和目标实体是否存在
      const sourceExists = newNodes.find(n => n.id === sourceEntityId);
      const targetExists = newNodes.find(n => n.id === targetEntityId);
      if (!sourceExists || !targetExists) return;

      const existingRelPos = existingPositions[relNodeId];

      // 创建关系节点
      newNodes.push({
        id: relNodeId,
        type: NodeType.RELATIONSHIP,
        data: {
          label: rel.relationshipName,
          onLabelChange: (newLabel: string) => updateNodeLabel(relNodeId, newLabel)
        },
        position: existingRelPos || { x: 0, y: 0 },
      });

      // 创建源端基数标签节点
      const sourceCardinalityId = `card-source-${relNodeId}`;
      const existingSourceCardPos = existingPositions[sourceCardinalityId];
      newNodes.push({
        id: sourceCardinalityId,
        type: NodeType.CARDINALITY,
        data: {
          label: rel.sourceCardinality,
          onLabelChange: (newLabel: string) => updateNodeLabel(sourceCardinalityId, newLabel)
        },
        position: existingSourceCardPos || { x: 0, y: 0 },
      });

      // 创建目标端基数标签节点
      const targetCardinalityId = `card-target-${relNodeId}`;
      const existingTargetCardPos = existingPositions[targetCardinalityId];
      newNodes.push({
        id: targetCardinalityId,
        type: NodeType.CARDINALITY,
        data: {
          label: rel.targetCardinality,
          onLabelChange: (newLabel: string) => updateNodeLabel(targetCardinalityId, newLabel)
        },
        position: existingTargetCardPos || { x: 0, y: 0 },
      });

      // 创建连接线
      newEdges.push({
        id: `link-${sourceEntityId}-${relNodeId}`,
        source: sourceEntityId,
        target: relNodeId,
        type: 'floating',
        style: { stroke: '#000000', strokeWidth: 2 },
      });

      newEdges.push({
        id: `link-${relNodeId}-${targetEntityId}`,
        source: relNodeId,
        target: targetEntityId,
        type: 'floating',
        style: { stroke: '#000000', strokeWidth: 2 },
      });
    });

    // 检查是否有新节点需要布局
    const hasNewNodes = newNodes.some(node => !existingPositions[node.id]);

    setNodes(newNodes);
    setEdges(newEdges);

    // 只有当有新节点时才重新布局
    if (hasNewNodes && newNodes.length > 0) {
      setTimeout(() => handleLayout(newNodes, newEdges), 50);
    }
  }, [manualEntities, manualRelationships, editMode]);

  // 从用例图数据生成节点和边
  const handleGenerateUseCase = () => {
    if (useCaseActors.length === 0) {
      alert('请先添加至少一个参与者');
      return;
    }

    const newNodes: Node[] = [];
    const newEdges: Edge[] = [];

    // 递归计算用例树的总数量（用于计算边界高度）
    const countUseCases = (useCase: UseCase): number => {
      let count = 1;
      if (useCase.children && useCase.children.length > 0) {
        count += useCase.children.reduce((sum, child) => sum + countUseCases(child), 0);
      }
      return count;
    };

    // 递归创建用例节点
    const createUseCaseNodes = (
      useCase: UseCase,
      actorNodeId: string,
      parentUseCaseId: string | null,
      parentNodeId: string | undefined,
      offsetX: number,
      offsetY: number,
      depth: number
    ) => {
      const useCaseNodeId = useCase.id;

      // 创建用例节点
      newNodes.push({
        id: useCaseNodeId,
        type: UseCaseNodeType.USECASE,
        data: {
          label: useCase.name,
          relationshipType: useCase.relationshipType,
        },
        position: { x: offsetX, y: offsetY },
        parentNode: parentNodeId,
      });

      // 创建连接
      if (depth === 0) {
        // 顶层用例：从参与者到用例的连接
        const edgeStyle = getEdgeStyleForRelationship(useCase.relationshipType);
        newEdges.push({
          id: `edge-${actorNodeId}-${useCaseNodeId}`,
          source: actorNodeId,
          target: useCaseNodeId,
          type: 'floating',
          data: { relationshipType: useCase.relationshipType },
          ...edgeStyle,
        });
      } else if (parentUseCaseId) {
        // 子用例：从父用例到子用例的连接
        const edgeStyle = getEdgeStyleForRelationship(useCase.relationshipType);
        newEdges.push({
          id: `edge-${parentUseCaseId}-${useCaseNodeId}`,
          source: parentUseCaseId,
          target: useCaseNodeId,
          type: 'floating',
          data: { relationshipType: useCase.relationshipType },
          ...edgeStyle,
        });
      }

      let currentY = offsetY + 80;

      // 如果用例有自己的边界，创建边界节点
      if (useCase.hasBoundary && useCase.children && useCase.children.length > 0) {
        const boundaryNodeId = `boundary-${useCase.id}`;
        const childCount = countUseCases(useCase);

        newNodes.push({
          id: boundaryNodeId,
          type: UseCaseNodeType.BOUNDARY,
          data: {
            label: useCase.boundaryName || '子系统',
          },
          position: { x: offsetX + 20, y: currentY },
          style: {
            width: 200,
            height: childCount * 80 + 60,
          },
          parentNode: parentNodeId,
        });

        // 创建子用例（在边界内）
        let childY = 40;
        if (useCase.children) {
          useCase.children.forEach((child) => {
            createUseCaseNodes(
              child,
              actorNodeId,
              useCaseNodeId,
              boundaryNodeId,
              40,
              childY,
              depth + 1
            );
            childY += 80;
          });
        }
        currentY += childCount * 80 + 60;
      } else if (useCase.children && useCase.children.length > 0) {
        // 没有边界，直接创建子用例
        useCase.children.forEach((child) => {
          createUseCaseNodes(
            child,
            actorNodeId,
            useCaseNodeId,
            parentNodeId,
            offsetX + 100,
            currentY,
            depth + 1
          );
          currentY += 80;
        });
      }
    };

    // 为每个参与者创建节点
    useCaseActors.forEach((actor, actorIndex) => {
      // 创建参与者节点
      const actorNodeId = actor.id;
      newNodes.push({
        id: actorNodeId,
        type: UseCaseNodeType.ACTOR,
        data: {
          label: actor.name,
        },
        position: { x: 100, y: actorIndex * 300 + 100 },
      });

      // 如果有边界，创建边界节点
      if (actor.hasBoundary && actor.useCases.length > 0) {
        const boundaryNodeId = `boundary-${actor.id}`;
        const totalUseCases = actor.useCases.reduce((sum, uc) => sum + countUseCases(uc), 0);

        newNodes.push({
          id: boundaryNodeId,
          type: UseCaseNodeType.BOUNDARY,
          data: {
            label: actor.boundaryName,
          },
          position: { x: 300, y: actorIndex * 300 + 50 },
          style: {
            width: 300,
            height: totalUseCases * 80 + 60,
          },
        });

        // 创建用例节点（在边界内）
        let useCaseY = 40;
        actor.useCases.forEach((useCase) => {
          createUseCaseNodes(
            useCase,
            actorNodeId,
            null,
            boundaryNodeId,
            40,
            useCaseY,
            0
          );
          useCaseY += countUseCases(useCase) * 80;
        });
      } else {
        // 没有边界，直接创建用例节点
        let useCaseY = actorIndex * 300 + 100;
        actor.useCases.forEach((useCase) => {
          createUseCaseNodes(
            useCase,
            actorNodeId,
            null,
            undefined,
            400,
            useCaseY,
            0
          );
          useCaseY += countUseCases(useCase) * 80;
        });
      }
    });

    // 添加手动关系的边
    useCaseManualRelationships.forEach((rel) => {
      const edgeStyle = getEdgeStyleForRelationship(rel.relationshipType);
      newEdges.push({
        id: rel.id,
        source: rel.sourceId,
        target: rel.targetId,
        type: 'floating',
        data: { relationshipType: rel.relationshipType },
        ...edgeStyle,
      });
    });

    // 暂时禁用历史记录保存
    isUndoRedoRef.current = true;

    setNodes(newNodes);
    setEdges(newEdges);

    // 生成后保存初始历史状态
    setTimeout(() => {
      const initialState: HistoryState = {
        nodes: JSON.parse(JSON.stringify(newNodes)),
        edges: JSON.parse(JSON.stringify(newEdges))
      };
      setHistory([initialState]);
      setHistoryIndex(0);
      historyIndexRef.current = 0;

      const stateKey = JSON.stringify({
        nodeIds: newNodes.map(n => n.id).sort(),
        edgeIds: newEdges.map(e => e.id).sort(),
        nodeData: newNodes.map(n => ({ id: n.id, data: n.data }))
      });
      lastSavedStateRef.current = stateKey;

      // 重新启用历史记录保存
      isUndoRedoRef.current = false;

      // 标记用例图已生成
      setIsUseCaseGenerated(true);

      fitView({ padding: 0.2 });
    }, 100);
  };

  // 点击边进行编辑
  const onEdgeClick = useCallback((_: React.MouseEvent, edge: Edge) => {
    if (diagramType === 'usecase') {
      setEditingEdge(edge.id);
      setShowRelationshipSelector(true);
    }
  }, [diagramType]);

  // 更新边的关系类型
  const handleEdgeTypeUpdate = useCallback((type: 'association' | 'include' | 'extend' | 'generalization') => {
    if (editingEdge) {
      if (diagramType === 'usecase') {
        // 用例图：更新手动关系状态
        setUseCaseManualRelationships(prev =>
          prev.map(rel =>
            rel.id === editingEdge
              ? { ...rel, relationshipType: type }
              : rel
          )
        );
      } else {
        // ER图：直接更新边样式
        const edgeStyle = getEdgeStyleForRelationship(type);
        setEdges((eds) =>
          eds.map((edge) =>
            edge.id === editingEdge
              ? { ...edge, data: { ...edge.data, relationshipType: type }, ...edgeStyle }
              : edge
          )
        );
      }
    }
    setShowRelationshipSelector(false);
    setEditingEdge(null);
  }, [editingEdge, setEdges, diagramType, setUseCaseManualRelationships]);

  // 取消编辑
  const handleCancelRelationship = useCallback(() => {
    setShowRelationshipSelector(false);
    setEditingEdge(null);
  }, []);

  // 实时更新用例图：当 useCaseActors 或 useCaseManualRelationships 变化且已生成过用例图时，自动重新生成
  useEffect(() => {
    if (isUseCaseGenerated && diagramType === 'usecase' && useCaseActors.length > 0) {
      handleGenerateUseCase();
    }
  }, [useCaseActors, useCaseManualRelationships, diagramType, isUseCaseGenerated]);

  const handleClear = () => {
    if (confirm('确定要清空画布吗？')) {
      setNodes([]);
      setEdges([]);
      setParsedData([]);
      setManualEntities([]);
      setManualRelationships([]);
    }
  };

  // 获取单个实体及其相关节点（用于批量导出）
  const getEntityNodes = useCallback((entityId: string) => {
    const entityNodeId = `entity-${entityId}`;
    const entityNode = nodes.find(n => n.id === entityNodeId);
    if (!entityNode) return { nodes: [], edges: [] };

    // 找到与该实体相关的所有节点
    const relatedNodeIds = new Set<string>([entityNodeId]);

    // 找到连接到该实体的所有边
    const relatedEdges = edges.filter(edge => {
      if (edge.source === entityNodeId || edge.target === entityNodeId) {
        const otherNodeId = edge.source === entityNodeId ? edge.target : edge.source;
        const otherNode = nodes.find(n => n.id === otherNodeId);
        // 只包含属性节点
        if (otherNode?.type === NodeType.ATTRIBUTE) {
          relatedNodeIds.add(otherNodeId);
          return true;
        }
      }
      return false;
    });

    const relatedNodes = nodes.filter(n => relatedNodeIds.has(n.id));

    return { nodes: relatedNodes, edges: relatedEdges };
  }, [nodes, edges]);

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
        {/* 图表类型切换 */}
        <div className="flex border-b border-slate-200 bg-gradient-to-r from-blue-50 to-purple-50">
          <button
            onClick={() => setDiagramType('er')}
            className={`flex-1 py-3 px-4 text-sm font-medium transition-colors flex items-center justify-center gap-2 ${
              diagramType === 'er'
                ? 'text-blue-600 border-b-2 border-blue-600 bg-white'
                : 'text-slate-500 hover:text-slate-700 hover:bg-white/50'
            }`}
          >
            <Database size={16} />
            ER 图
          </button>
          <button
            onClick={() => setDiagramType('usecase')}
            className={`flex-1 py-3 px-4 text-sm font-medium transition-colors flex items-center justify-center gap-2 ${
              diagramType === 'usecase'
                ? 'text-purple-600 border-b-2 border-purple-600 bg-white'
                : 'text-slate-500 hover:text-slate-700 hover:bg-white/50'
            }`}
          >
            <GitBranch size={16} />
            用例图
          </button>
        </div>

        {/* ER图模式 */}
        {diagramType === 'er' && (
          <>
            {/* 模式切换标签 */}
            <div className="flex border-b border-slate-200">
              <button
                onClick={() => setEditMode('sql')}
                className={`flex-1 py-3 px-4 text-sm font-medium transition-colors flex items-center justify-center gap-2 ${
                  editMode === 'sql'
                    ? 'text-blue-600 border-b-2 border-blue-600 bg-blue-50'
                    : 'text-slate-500 hover:text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Database size={16} />
                SQL 解析
              </button>
              <button
                onClick={() => setEditMode('manual')}
                className={`flex-1 py-3 px-4 text-sm font-medium transition-colors flex items-center justify-center gap-2 ${
                  editMode === 'manual'
                    ? 'text-blue-600 border-b-2 border-blue-600 bg-blue-50'
                    : 'text-slate-500 hover:text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Edit3 size={16} />
                节点修改
              </button>
            </div>

            {/* SQL 输入模式 */}
            {editMode === 'sql' && (
          <>
            <div className="p-4 border-b border-slate-100 bg-slate-50">
              <p className="text-xs text-slate-500">支持 MySQL/PostgreSQL 语法，解析后可在节点修改中编辑</p>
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
            </div>
          </>
        )}

        {/* 手动编辑模式 */}
        {editMode === 'manual' && (
          <div className="flex-1 flex flex-col overflow-hidden">
            {/* 实体/关系标签切换 */}
            <div className="flex border-b border-slate-200 bg-slate-50">
              <button
                onClick={() => setActiveTab('entities')}
                className={`flex-1 py-2 px-3 text-xs font-medium transition-colors ${
                  activeTab === 'entities'
                    ? 'text-blue-600 border-b-2 border-blue-600 bg-white'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                实体和属性
              </button>
              <button
                onClick={() => setActiveTab('relationships')}
                className={`flex-1 py-2 px-3 text-xs font-medium transition-colors ${
                  activeTab === 'relationships'
                    ? 'text-blue-600 border-b-2 border-blue-600 bg-white'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                关联关系
              </button>
            </div>

            {/* 编辑面板内容 */}
            <div className="flex-1 overflow-hidden">
              {activeTab === 'entities' ? (
                <EntityEditor
                  entities={manualEntities}
                  onEntitiesChange={setManualEntities}
                />
              ) : (
                <RelationshipEditor
                  entities={manualEntities}
                  relationships={manualRelationships}
                  onRelationshipsChange={setManualRelationships}
                />
              )}
            </div>
          </div>
        )}
          </>
        )}

        {/* 用例图模式 */}
        {diagramType === 'usecase' && (
          <UseCaseEditor
            actors={useCaseActors}
            onActorsChange={setUseCaseActors}
            manualRelationships={useCaseManualRelationships}
            onManualRelationshipsChange={setUseCaseManualRelationships}
            onGenerate={handleGenerateUseCase}
          />
        )}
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
            onEdgeClick={onEdgeClick}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            fitView
            className="bg-white"
            minZoom={0.1}
            connectionMode="loose"
            connectOnClick={false}
          >
            <Background gap={20} color="#e5e5e5" />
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
          onExport={() => setShowExportDialog(true)}
          onUndo={handleUndo}
          onRedo={handleRedo}
          canUndo={canUndo}
          canRedo={canRedo}
          showAttributes={showAttributes}
          setShowAttributes={setShowAttributes}
          showRelationships={showRelationships}
          setShowRelationships={setShowRelationships}
          diagramType={diagramType}
        />
      </div>

      {/* 导出对话框 */}
      <ExportDialog
        isOpen={showExportDialog}
        onClose={() => setShowExportDialog(false)}
        reactFlowWrapper={reactFlowWrapper}
        entities={manualEntities.length > 0 ? manualEntities : parsedData}
        nodes={nodes}
        edges={edges}
        getEntityNodes={getEntityNodes}
        showAttributes={showAttributes}
        showRelationships={showRelationships}
        diagramType={diagramType}
      />

      {/* 关系类型选择器 */}
      {showRelationshipSelector && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={handleCancelRelationship}>
          <div className="bg-white rounded-lg shadow-xl p-6 w-80" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-semibold mb-4 text-slate-700">选择关系类型</h3>
            <div className="space-y-2">
              <button
                onClick={() => handleEdgeTypeUpdate('association')}
                className="w-full py-2 px-4 text-left bg-slate-50 hover:bg-blue-50 rounded-lg transition-colors text-sm"
              >
                关联 (Association)
              </button>
              <button
                onClick={() => handleEdgeTypeUpdate('include')}
                className="w-full py-2 px-4 text-left bg-slate-50 hover:bg-blue-50 rounded-lg transition-colors text-sm"
              >
                包含 (&lt;&lt;include&gt;&gt;)
              </button>
              <button
                onClick={() => handleEdgeTypeUpdate('extend')}
                className="w-full py-2 px-4 text-left bg-slate-50 hover:bg-blue-50 rounded-lg transition-colors text-sm"
              >
                扩展 (&lt;&lt;extend&gt;&gt;)
              </button>
              <button
                onClick={() => handleEdgeTypeUpdate('generalization')}
                className="w-full py-2 px-4 text-left bg-slate-50 hover:bg-blue-50 rounded-lg transition-colors text-sm"
              >
                泛化 (Generalization)
              </button>
            </div>
            <button
              onClick={handleCancelRelationship}
              className="mt-4 w-full py-2 px-4 bg-slate-200 hover:bg-slate-300 rounded-lg transition-colors text-sm"
            >
              取消
            </button>
          </div>
        </div>
      )}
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