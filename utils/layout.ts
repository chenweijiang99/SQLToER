import dagre from 'dagre';
import { Node, Edge } from 'reactflow';

export const getLayoutedElements = (nodes: Node[], edges: Edge[]) => {
  const dagreGraph = new dagre.graphlib.Graph();
  dagreGraph.setDefaultEdgeLabel(() => ({}));

  // Increase separation for clearer diagrams
  dagreGraph.setGraph({
    rankdir: 'LR',
    nodesep: 150,
    ranksep: 200
  });

  // Filter out Attribute and Cardinality nodes for the main skeleton layout
  const skeletonNodes = nodes.filter(n => n.type !== 'attribute' && n.type !== 'cardinality');

  // Filter edges that connect skeleton nodes (Entity <-> Relationship)
  const skeletonEdges = edges.filter(e => {
    const sourceNode = nodes.find(n => n.id === e.source);
    const targetNode = nodes.find(n => n.id === e.target);
    return sourceNode?.type !== 'attribute' && targetNode?.type !== 'attribute' &&
           sourceNode?.type !== 'cardinality' && targetNode?.type !== 'cardinality';
  });

  // 1. Layout the Skeleton (Entities & Relationships)
  skeletonNodes.forEach((node) => {
    // Entities and Relationships get a standard size box for layout
    dagreGraph.setNode(node.id, { width: 160, height: 100 });
  });

  skeletonEdges.forEach((edge) => {
    dagreGraph.setEdge(edge.source, edge.target);
  });

  dagre.layout(dagreGraph);

  // Map to store final positions
  const finalPositions: Record<string, { x: number, y: number }> = {};

  // Apply Dagre positions to skeleton nodes
  skeletonNodes.forEach((node) => {
    const nodeWithPosition = dagreGraph.node(node.id);
    finalPositions[node.id] = {
      x: nodeWithPosition.x - 80, // Center offset
      y: nodeWithPosition.y - 50,
    };
  });

  // 2. Layout Attributes Radially around their connected Entity
  // We need to group attributes by the entity they connect to
  const entityAttributes: Record<string, Node[]> = {};

  edges.forEach(edge => {
    const source = nodes.find(n => n.id === edge.source);
    const target = nodes.find(n => n.id === edge.target);

    // Check if edge connects Entity -> Attribute
    if (source?.type === 'entity' && target?.type === 'attribute') {
      if (!entityAttributes[source.id]) entityAttributes[source.id] = [];
      entityAttributes[source.id].push(target);
    }
  });

  // Calculate position for attributes
  Object.entries(entityAttributes).forEach(([entityId, attrs]) => {
    const entityPos = finalPositions[entityId];
    if (!entityPos) return;

    const centerX = entityPos.x + 80; // center of entity
    const centerY = entityPos.y + 50;

    const count = attrs.length;
    // Radius depends on number of attributes to avoid overlap
    const radius = 140 + (count > 10 ? count * 5 : 0);

    // Distribute in a circle
    const angleStep = (2 * Math.PI) / count;

    attrs.forEach((attr, index) => {
      // Start from -PI/2 (top)
      const angle = index * angleStep - Math.PI / 2;
      const attrX = centerX + radius * Math.cos(angle) - 60; // 60 = half width of attribute
      const attrY = centerY + radius * Math.sin(angle) - 30; // 30 = half height

      finalPositions[attr.id] = { x: attrX, y: attrY };
    });
  });

  // 3. Position Cardinality labels along relationship edges
  const cardinalityNodes = nodes.filter(n => n.type === 'cardinality');

  cardinalityNodes.forEach((cardNode) => {
    // Extract relationship ID from cardinality node ID
    // Format: card-source-rel-... or card-target-rel-...
    const isSource = cardNode.id.startsWith('card-source-');
    const relId = cardNode.id.replace(/^card-(source|target)-/, '');

    // Find the relationship node
    const relNode = nodes.find(n => n.id === relId);
    if (!relNode || !finalPositions[relId]) return;

    const relPos = finalPositions[relId];

    // Find connected entities for this relationship
    const relEdges = edges.filter(e =>
      (e.source === relId || e.target === relId) &&
      (nodes.find(n => n.id === e.source)?.type === 'entity' ||
       nodes.find(n => n.id === e.target)?.type === 'entity')
    );

    if (relEdges.length >= 2) {
      // Get the two entity positions
      const sourceEdge = relEdges.find(e => e.target === relId);
      const targetEdge = relEdges.find(e => e.source === relId);

      if (sourceEdge && targetEdge) {
        const sourceEntityPos = finalPositions[sourceEdge.source];
        const targetEntityPos = finalPositions[targetEdge.target];

        if (sourceEntityPos && targetEntityPos) {
          const relCenterX = relPos.x + 32; // center of relationship diamond
          const relCenterY = relPos.y + 32;

          if (isSource) {
            // Position between source entity and relationship
            const sourceCenterX = sourceEntityPos.x + 80;
            const sourceCenterY = sourceEntityPos.y + 50;
            const midX = (sourceCenterX + relCenterX) / 2;
            const midY = (sourceCenterY + relCenterY) / 2;
            finalPositions[cardNode.id] = { x: midX - 15, y: midY - 10 };
          } else {
            // Position between relationship and target entity
            const targetCenterX = targetEntityPos.x + 80;
            const targetCenterY = targetEntityPos.y + 50;
            const midX = (relCenterX + targetCenterX) / 2;
            const midY = (relCenterY + targetCenterY) / 2;
            finalPositions[cardNode.id] = { x: midX - 15, y: midY - 10 };
          }
        }
      }
    }
  });

  // Apply positions to all nodes
  const layoutedNodes = nodes.map((node) => {
    const pos = finalPositions[node.id] || node.position;
    // Removed specific sourcePosition/targetPosition to allow flexible multi-handle connections
    return {
      ...node,
      position: { x: pos.x, y: pos.y },
    };
  });

  return { nodes: layoutedNodes, edges };
};