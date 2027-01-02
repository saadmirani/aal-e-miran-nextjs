'use client';

import { useRef, useCallback } from 'react';
import * as d3 from 'd3';

function isProphetMuhammad(name) {
   const normalizedName = String(name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
   return normalizedName.startsWith('sarwarekaaynat') &&
      normalizedName.includes('hazratmuhammad') &&
      /mustafa|musatafa/.test(normalizedName);
}

function isImportantFigure(personData) {
   return personData?.isImportant ||
      String(personData?.displayBadge || '').trim().toLowerCase() === 'sahaba';
}

function getNodeNameLines(personData) {
   const words = String(personData?.name || '').split(/\s+/).filter(Boolean);
   if (isProphetMuhammad(personData?.name)) {
      return [
         words.slice(0, 1).join(' '),
         words.slice(1, 3).join(' '),
         words.slice(3).join(' ')
      ].filter(Boolean);
   }
   if (words.length <= 2) return [words.join(' ')];
   const mid = Math.ceil(words.length / 2);
   return [words.slice(0, mid).join(' '), words.slice(mid).join(' ')].filter(Boolean);
}

function getTreeStatistics(node) {
   if (!node) return { generations: 0, totalPeople: 0, livingPeople: 0, deceasedPeople: 0, averageAge: 0 };

   function getDepth(n) {
      const visible = (Array.isArray(n.children) && n.children.length > 0) ? n.children : [];
      const collapsed = (Array.isArray(n._children) && n._children.length > 0) ? n._children : [];
      const allKids = [...visible, ...collapsed];
      if (allKids.length === 0) return 1;
      return 1 + Math.max(...allKids.map(getDepth));
   }

   const people = [];
   function flatten(n) {
      if (n) {
         people.push(n);
         // Walk both visible (children) and collapsed (_children) so the total
         // count reflects every person in the tree, not just the expanded nodes.
         if (Array.isArray(n.children)) n.children.forEach(flatten);
         if (Array.isArray(n._children)) n._children.forEach(flatten);
      }
   }
   flatten(node);

   let totalAge = 0, ageCount = 0, livingCount = 0, deceasedCount = 0;
   people.forEach(p => {
      if (p.alive) livingCount++; else deceasedCount++;
      if (p.dob && p.dod) {
         const dobYear = parseInt((p.dob.match(/\d{4}/) || [])[0] || 0);
         const dodYear = parseInt((p.dod.match(/\d{4}/) || [])[0] || 0);
         if (dobYear > 0 && dodYear > 0 && dodYear >= dobYear) { totalAge += dodYear - dobYear; ageCount++; }
      }
   });

   return {
      generations: getDepth(node),
      totalPeople: people.length,
      livingPeople: livingCount,
      deceasedPeople: deceasedCount,
      averageAge: ageCount > 0 ? Math.round(totalAge / ageCount) : 0,
   };
}

function expandPathToNode(node, personId) {
   if (!node) return false;
   if (String(node.id) === String(personId) || String(node.dbId) === String(personId)) return true;

   const visibleChildren = Array.isArray(node.children) ? node.children : [];
   for (const child of visibleChildren) {
      if (expandPathToNode(child, personId)) return true;
   }

   const collapsedChildren = Array.isArray(node._children) ? node._children : [];
   for (const child of collapsedChildren) {
      if (expandPathToNode(child, personId)) {
         node.children = [...visibleChildren, ...collapsedChildren];
         delete node._children;
         return true;
      }
   }

   return false;
}

function expandNodeChildrenById(node, personId) {
   if (!node) return false;
   if (String(node.id) === String(personId) || String(node.dbId) === String(personId)) {
      const visibleChildren = Array.isArray(node.children) ? node.children : [];
      const collapsedChildren = Array.isArray(node._children) ? node._children : [];
      if (collapsedChildren.length > 0) {
         node.children = [...visibleChildren, ...collapsedChildren];
         delete node._children;
      }
      return true;
   }

   const children = [
      ...(Array.isArray(node.children) ? node.children : []),
      ...(Array.isArray(node._children) ? node._children : [])
   ];
   return children.some((child) => expandNodeChildrenById(child, personId));
}

export function useTreeRendering(config, handleNodeClick, setSection, onLinkedFamilyClick, editingTools) {
   const svgRef = useRef();
   const rootRef = useRef(null);
   const zoomRef = useRef(null);
   const zoomTransformRef = useRef(null);
   const peopleRef = useRef([]);
   const statsRef = useRef(null);
   const mutableTreeRef = useRef(null);
   const sourceTreeRef = useRef(null);
   const autoFocusedIdRef = useRef(null);
   const lastUrlFocusIdRef = useRef(null);
   const pendingAnchorRef = useRef(null);
   const highlightTimerRef = useRef(null);
   // Track node IDs explicitly expanded by the user so we can restore them after re-initialization.
   const expandedNodeIds = useRef(new Set());

   const hasMeaningfulProfileData = (personData) => {
      return Boolean(personData && personData.name && String(personData.name).trim());
   };

   const getNodeYearsText = (personData) => {
      const dob = (personData?.dob || '').trim();
      const dod = (personData?.dod || '').trim();

      if (personData?.alive) {
         return dob ? `b. ${dob}` : '';
      }

      if (!dob && !dod) return '';
      if (dob && dod) return `b. ${dob} - d. ${dod}`;
      if (dob) return `b. ${dob}`;
      return `d. ${dod}`;
   };

   const getNodeBodyBaseY = (personData) => {
      if (isProphetMuhammad(personData?.name)) return 180;
      if (isImportantFigure(personData)) return 128;
      const words = (personData?.name || '').split(/\s+/).filter(Boolean);
      const yearsBase = 58 + (words.length > 2 ? 2 : 1) * 16;
      return yearsBase;
   };

   const getNodeNoChildY = (personData) => {
      const yearsY = getNodeBodyBaseY(personData);
      return getNodeYearsText(personData) ? yearsY + 14 : yearsY;
   };

   const getNodeFooterBaseY = (personData) => {
      let y = getNodeBodyBaseY(personData);
      if (getNodeYearsText(personData)) y += 16;
      if (personData?.isLawald) y += 16;
      return y;
   };

   // Keep selected branches collapsed by default, while allowing explicit expand per node.
   // 1) Female branches stay collapsed (existing behavior)
   // 2) Out-of-family branches are no longer auto-collapsed, because this was
   //    hiding newly added linked children after refresh.
   const collapseDefaultBranches = (node, isRoot = false) => {
      if (!node || !Array.isArray(node.children) || node.children.length === 0) return;

      // Recurse first so descendants decide their own collapsed state.
      node.children.forEach((child) => collapseDefaultBranches(child, false));

      const shouldCollapseByGender = !isRoot && node.gender === 'female';

      if (shouldCollapseByGender && Array.isArray(node.children) && node.children.length > 0) {
         node._children = [...(Array.isArray(node._children) ? node._children : []), ...node.children];
         delete node.children;
      }
   };

   // Re-expand nodes the user previously expanded so state survives data refreshes.
   const reExpandUserExpanded = (node) => {
      if (!node) return;
      if (node.id && expandedNodeIds.current.has(node.id)) {
         if (Array.isArray(node._children) && node._children.length > 0) {
            node.children = node._children;
            delete node._children;
         }
      }
      const kids = Array.isArray(node.children) ? node.children
         : Array.isArray(node._children) ? node._children : [];
      kids.forEach(reExpandUserExpanded);
   };

   const drawTree = useCallback(() => {
      try {
         if (!config.jsonData || !svgRef.current) return;

         // Initialize a mutable collapsed copy whenever source tree changes.
         if (sourceTreeRef.current !== config.jsonData) {
            sourceTreeRef.current = config.jsonData;
            mutableTreeRef.current = JSON.parse(JSON.stringify(config.jsonData));
            collapseDefaultBranches(mutableTreeRef.current, true);
            // Restore any branches the user had manually expanded.
            reExpandUserExpanded(mutableTreeRef.current);
            autoFocusedIdRef.current = null;
            lastUrlFocusIdRef.current = null;
         }

         if (config.urlFocusId) {
            expandPathToNode(mutableTreeRef.current, config.urlFocusId);
         }
         if (config.urlFocusId && config.maternalFocusId) {
            expandNodeChildrenById(mutableTreeRef.current, config.urlFocusId);
         }

         const container = svgRef.current.closest('.tree-container') || svgRef.current.parentElement;
         const containerRect = container ? container.getBoundingClientRect() : null;
         const width = (containerRect?.width > 0 ? containerRect.width : null) ||
            (container?.clientWidth > 0 ? container.clientWidth : null) ||
            window.innerWidth - 260;
         const height = (containerRect?.height > 0 ? containerRect.height : null) ||
            (container?.clientHeight > 0 ? container.clientHeight : null) ||
            window.innerHeight - 140;

         const svg = d3.select(svgRef.current);
         svg.attr('width', width).attr('height', height);
         svg.selectAll('*').remove();

         const treeNodeData = [];
         const collectTreeNodeData = (node) => {
            if (!node) return;
            treeNodeData.push(node);
            (Array.isArray(node.children) ? node.children : []).forEach(collectTreeNodeData);
            (Array.isArray(node._children) ? node._children : []).forEach(collectTreeNodeData);
         };
         collectTreeNodeData(mutableTreeRef.current);

         const root = d3.hierarchy(mutableTreeRef.current);
         // Keep branch orientation stable across redraws.
         // Prefer deeper subtrees on the left, then fall back to name for deterministic ordering.
         root.sort((a, b) => {
            const depthDelta = (b.height || 0) - (a.height || 0);
            if (depthDelta !== 0) return depthDelta;
            const aName = String(a.data?.name || '').toLowerCase();
            const bName = String(b.data?.name || '').toLowerCase();
            return aName.localeCompare(bName);
         });
         const treeLayout = d3.tree().nodeSize([240, 180]);
         treeLayout(root);

         const prophetNode = root.descendants().find((d) => d.data && !d.data.isVirtualRoot &&
            isProphetMuhammad(d.data.name));
         const specialFigureSpacing = new Map();
         root.descendants().forEach((d) => {
            if (d.data.isVirtualRoot) return;
            const spacing = isProphetMuhammad(d.data.name) ? 90 : isImportantFigure(d.data) ? 40 : 0;
            specialFigureSpacing.set(d.depth, Math.max(specialFigureSpacing.get(d.depth) || 0, spacing));
         });
         let accumulatedSpacing = 0;
         for (let depth = 1; depth <= root.height; depth += 1) {
            accumulatedSpacing += specialFigureSpacing.get(depth - 1) || 0;
            root.descendants()
               .filter((d) => d.depth === depth)
               .forEach((d) => { d.y += accumulatedSpacing; });
         }

         rootRef.current = root;
         statsRef.current = getTreeStatistics(mutableTreeRef.current);

         // Build people list for search
         const peopleList = [];
         root.descendants().forEach((d) => {
            if (d.data && d.data.name) {
               peopleList.push({
                  id: d.data.id,
                  name: d.data.name || '',
                  fname: d.data.fname || '',
                  parentName: d.parent && d.parent.data ? d.parent.data.name || '' : '',
                  gender: d.data.gender || null,
                  focusId: d.data.id,
                  type: 'person',
               });
            }
            if (d.data && d.data.spouse) {
               const spouses = Array.isArray(d.data.spouse) ? d.data.spouse : [d.data.spouse];
               spouses.forEach((s) => {
                  peopleList.push({
                     id: s.id || `${d.data.id}-spouse`,
                     name: s.name || '',
                     fname: s.fname || '',
                     parentName: d.data.name || '',
                     gender: s.gender || null,
                     focusId: d.data.id,
                     type: 'spouse',
                  });
               });
            }
         });
         peopleRef.current = peopleList;

         // Calculate bounds — exclude the virtual root node itself (it sits one row
         // above all lineage heads and is invisible), so the viewport centres on real content.
         const realNodes = root.descendants().filter(d => !d.data.isVirtualRoot);
         const bounds = {
            minX: d3.min(realNodes, (d) => d.x),
            maxX: d3.max(realNodes, (d) => d.x),
            // minY from real nodes, not 0, so the virtual-root row doesn't add dead space at top.
            minY: d3.min(realNodes, (d) => d.y) ?? 0,
            maxY: d3.max(realNodes, (d) => d.y),
         };

         const offsetX = width / 2 - (bounds.maxX + bounds.minX) / 2;
         const offsetY = Math.max(60, (height - (bounds.maxY - bounds.minY)) / 2) - bounds.minY;

         const g = svg.append('g').attr('transform', `translate(${offsetX},${offsetY})`);

         // Zoom behavior
         const zoom = d3.zoom().on('zoom', (event) => {
            g.attr('transform', event.transform);
            zoomTransformRef.current = event.transform;
         });
         zoomRef.current = zoom;
         svg.call(zoom);

         // Keep current viewport stable across redraws (e.g. expand/collapse),
         // so the tree does not jump to another area.
         if (zoomTransformRef.current) {
            svg.call(zoom.transform, zoomTransformRef.current);
         }

         // If redraw was triggered by expand/collapse, keep the clicked node
         // at the same on-screen position so expansion feels in-place.
         if (pendingAnchorRef.current) {
            const anchor = pendingAnchorRef.current;
            const anchoredNode = root.descendants().find((d) => {
               if (!d.data) return false;
               if (anchor.dataRef && d.data === anchor.dataRef) return true;
               return anchor.nodeId != null && d.data.id === anchor.nodeId;
            });
            if (anchoredNode) {
               const currentScale = zoomTransformRef.current?.k || 1;
               const anchoredTransform = d3.zoomIdentity
                  .translate(anchor.screenX - anchoredNode.x * currentScale, anchor.screenY - anchoredNode.y * currentScale)
                  .scale(currentScale);
               svg.call(zoom.transform, anchoredTransform);
            }
            pendingAnchorRef.current = null;
         }

         // Default focus
         const defaultId = config.defaultFocusId;
         const urlFocusId = config.urlFocusId || null;
         const maternalFocusId = config.maternalFocusId || null;
         const urlFocusKey = urlFocusId ? `${urlFocusId}:${maternalFocusId || ''}` : null;
         const targetNode = root.descendants().find((d) => d.data &&
            (String(d.data.id) === String(defaultId) || String(d.data.dbId) === String(defaultId)));
         const urlTargetNode = urlFocusId
            ? root.descendants().find((d) => d.data && !d.data.isVirtualRoot &&
               (String(d.data.id) === String(urlFocusId) || String(d.data.dbId) === String(urlFocusId)))
            : null;
         const maternalTargetNodes = maternalFocusId
            ? root.descendants().filter((d) => d.data &&
               String(d.data.motherId) === String(maternalFocusId) &&
               (!urlTargetNode || urlTargetNode.data.gender === 'female' ||
                  String(d.data.fatherId) === String(urlTargetNode.data.dbId)))
            : [];
         if (urlFocusId && urlTargetNode && lastUrlFocusIdRef.current !== urlFocusKey) {
            const focusNodes = [urlTargetNode, ...maternalTargetNodes];
            const minX = Math.min(...focusNodes.map((d) => d.x));
            const maxX = Math.max(...focusNodes.map((d) => d.x));
            const minY = Math.min(...focusNodes.map((d) => d.y));
            const maxY = Math.max(...focusNodes.map((d) => d.y));
            const tx = width / 2 - (minX + maxX) / 2;
            const ty = height / 2 - (minY + maxY) / 2;
            const focusedTransform = d3.zoomIdentity.translate(tx, ty).scale(1);
            svg.call(zoom.transform, focusedTransform);
            zoomTransformRef.current = focusedTransform;
            lastUrlFocusIdRef.current = urlFocusKey;
            autoFocusedIdRef.current = defaultId;
         } else if (autoFocusedIdRef.current !== defaultId && !zoomTransformRef.current) {
            if (urlTargetNode) {
               const tx = width / 2 - urlTargetNode.x;
               const ty = height / 2 - urlTargetNode.y;
               svg.call(zoom.transform, d3.zoomIdentity.translate(tx, ty).scale(1));
               zoomTransformRef.current = d3.zoomIdentity.translate(tx, ty).scale(1);
            } else if (prophetNode) {
               const tx = width / 2 - prophetNode.x;
               const ty = height / 2 - prophetNode.y;
               svg.call(zoom.transform, d3.zoomIdentity.translate(tx, ty).scale(1));
               zoomTransformRef.current = d3.zoomIdentity.translate(tx, ty).scale(1);
            } else {
               // Fit-to-screen on initial load: scale down wide/tall trees so the whole
               // tree is visible, but never zoom in beyond 1x.
               const treeWidth = bounds.maxX - bounds.minX || 1;
               const treeHeight = bounds.maxY - bounds.minY || 1;
               const padding = 80; // px padding on each side
               const scaleX = (width - padding * 2) / treeWidth;
               const scaleY = (height - padding * 2) / treeHeight;
               const s = Math.min(scaleX, scaleY, 1); // never zoom in, only out
               // Center the full tree in the viewport
               const cx = (bounds.minX + bounds.maxX) / 2;
               const cy = (bounds.minY + bounds.maxY) / 2;
               const tx = width / 2 - cx * s;
               const ty = height / 2 - cy * s;
               svg.call(zoom.transform, d3.zoomIdentity.translate(tx, ty).scale(s));
            }
            autoFocusedIdRef.current = defaultId;
         }

         // Draw links — skip links TO the virtual root (it's invisible, no line needed)
         g.selectAll('.link')
            .data(root.links().filter(l => !l.target.data.isVirtualRoot && !l.source.data.isVirtualRoot))
            .enter()
            .append('path')
            .attr('class', 'link')
            .attr('d', d3.linkVertical().x((d) => d.x).y((d) => d.y));

         // Draw nodes
         const nodes = g.selectAll('.node')
            .data(root.descendants())
            .enter()
            .append('g')
            .attr('class', (d) => `node ${hasMeaningfulProfileData(d.data) ? 'has-popup' : 'no-popup'} ${editingTools?.enabled ? 'edit-mode' : ''}`)
            .attr('transform', (d) => `translate(${d.x},${d.y})`)
            .style('cursor', (d) => hasMeaningfulProfileData(d.data) ? 'pointer' : 'default');

         // Virtual root: truly invisible — no circle, no text, no badge.
         // Its only purpose is to give D3 a single hierarchy root when the family
         // has multiple disconnected lineage founders.
         nodes.filter(d => d.data.isVirtualRoot === true)
            .style('pointer-events', 'none');
         // intentionally renders nothing

         // For all REAL person nodes, draw the usual circle + icon + badges.
         const personNodes = nodes.filter(d => !d.data.isVirtualRoot);

         // Node circle
         personNodes.append('circle')
            .attr('r', (d) => isProphetMuhammad(d.data.name) ? 78 : isImportantFigure(d.data) ? 56 : 42)
            .attr('class', (d) => {
               const isProphet = isProphetMuhammad(d.data.name);
               const isImportant = isImportantFigure(d.data);
               return `node-bg ${d.data.gender || 'unknown'}${isProphet ? ' prophet-figure' : isImportant ? ' important-figure' : ''}`;
            });

         // Person icon
         personNodes.append('foreignObject')
            .attr('x', (d) => isProphetMuhammad(d.data.name) ? -39 : -26)
            .attr('y', (d) => isProphetMuhammad(d.data.name) ? -43 : -30)
            .attr('width', (d) => isProphetMuhammad(d.data.name) ? 78 : 52)
            .attr('height', (d) => isProphetMuhammad(d.data.name) ? 78 : 52)
            .append('xhtml:div')
            .style('display', 'flex').style('align-items', 'center').style('justify-content', 'center')
            .style('width', '100%').style('height', '100%')
            .html((d) => `<i class="fas fa-user" style="color: white; font-size: ${isProphetMuhammad(d.data.name) ? 58 : 40}px;"></i>`);

         // Alive indicator badge
         personNodes.filter((d) => !isProphetMuhammad(d.data.name))
            .append('circle')
            .attr('class', (d) => `alive-badge ${d.data.alive ? 'alive' : 'deceased'}`)
            .attr('r', 8).attr('cx', 32).attr('cy', 32);

         // Generation badge
         personNodes.append('circle')
            .attr('class', 'generation-badge')
            .attr('r', 12)
            .attr('cx', (d) => isProphetMuhammad(d.data.name) ? 55 : isImportantFigure(d.data) ? 40 : 30)
            .attr('cy', (d) => isProphetMuhammad(d.data.name) ? -55 : isImportantFigure(d.data) ? -40 : -30)
            .style('fill', '#FF6B35').style('stroke', '#fff').style('stroke-width', '2px');

         personNodes.append('text')
            .attr('class', 'generation-label')
            .attr('text-anchor', 'middle').attr('dominant-baseline', 'middle')
            .attr('x', (d) => isProphetMuhammad(d.data.name) ? 55 : isImportantFigure(d.data) ? 40 : 30)
            .attr('y', (d) => isProphetMuhammad(d.data.name) ? -55 : isImportantFigure(d.data) ? -40 : -30)
            .text((d) => d.depth + 1)
            .style('font-size', '11px').style('font-weight', '700').style('fill', '#fff').style('pointer-events', 'none');

         // Cross-family navigation link: show on hover in view mode (not edit mode), on node right side.
         if (!editingTools?.enabled) {
            personNodes.filter((d) => d.data.link === true)
               .append('text')
               .attr('class', 'tree-linked-family-action')
               .attr('x', 0)
               .attr('y', (d) => {
                  return getNodeFooterBaseY(d.data) + 4;
               })
               .attr('text-anchor', 'middle')
               .style('font-size', '11px')
               .style('fill', '#93c5fd')
               .style('opacity', 0.78)
               .style('cursor', 'pointer')
               .style('font-weight', '500')
               .text('🔁 Linked Family')
               .on('mouseover', function () {
                  d3.select(this)
                     .style('fill', '#1d4ed8')
                     .style('opacity', 1)
                     .style('font-weight', '700');
               })
               .on('mouseout', function () {
                  d3.select(this)
                     .style('fill', '#93c5fd')
                     .style('opacity', 0.78)
                     .style('font-weight', '500');
               })
               .on('click', function (event, d) {
                  event.stopPropagation();
                  d3.select(this)
                     .style('fill', '#1d4ed8')
                     .style('opacity', 1)
                     .style('font-weight', '700');
                  const linkedFamilies = Array.isArray(d.data.linkedFamilies) ? d.data.linkedFamilies : [];
                  if (linkedFamilies.length > 1 && onLinkedFamilyClick) {
                     onLinkedFamilyClick(d.data, linkedFamilies);
                     return;
                  }
                  if (linkedFamilies.length === 1 && setSection) {
                     setSection(linkedFamilies[0].familyQasba, d.data.id);
                     return;
                  }
                  if (d.data.link && d.data.qasba && setSection) {
                     setSection(d.data.qasba, d.data.id);
                  }
               });
         }

         // Expand/Collapse children control for each node with descendants.
         const nodesWithOwnChildren = personNodes.filter(
            (d) => (Array.isArray(d.data._children) && d.data._children.length > 0) ||
               (Array.isArray(d.data.children) && d.data.children.length > 0)
         );

         personNodes.filter((d) => d.data.gender === 'female')
            .each(function (d) {
               const maternalChildren = treeNodeData.filter((child) =>
                  child.motherId && String(child.motherId) === String(d.data.dbId)
               );
               const childGroups = new Map();
               maternalChildren.forEach((child) => {
                  const key = child.fatherId ? String(child.fatherId) : '';
                  if (!childGroups.has(key)) childGroups.set(key, []);
                  childGroups.get(key).push(child);
               });

               const footerBase = getNodeFooterBaseY(d.data);
               const hasOwnKids = (Array.isArray(d.data._children) && d.data._children.length > 0) ||
                  (Array.isArray(d.data.children) && d.data.children.length > 0);
               const linkedOffset = d.data.link && !editingTools?.enabled ? 22 : 0;
               const baseY = footerBase + 4 + linkedOffset + (hasOwnKids ? 18 : 0);
               const node = d3.select(this);

               if (childGroups.size === 0) {
                  if (!d.data.isLawald) {
                     node.append('text')
                        .attr('class', 'toggle-children-link')
                        .attr('text-anchor', 'middle')
                        .attr('y', baseY)
                        .style('font-size', '11px')
                        .style('fill', '#6b7280')
                        .style('font-weight', '500')
                        .text('No children');
                  }
                  return;
               }

               const spouses = Array.isArray(d.data.spouse)
                  ? d.data.spouse
                  : d.data.spouse ? [d.data.spouse] : [];

               [...childGroups.entries()].forEach(([fatherKey, children], index) => {
                  const fatherId = fatherKey || null;
                  const father = fatherId
                     ? spouses.find((spouse) => String(spouse.dbId) === fatherKey)
                     : null;
                  const fatherNode = fatherId
                     ? treeNodeData.find((person) => String(person.dbId) === fatherKey)
                     : null;
                  const label = childGroups.size > 1 && (father?.name || fatherNode?.name)
                     ? `→ See children: ${father?.name || fatherNode.name}`
                     : '→ See children';

                  node.append('text')
                     .attr('class', 'toggle-children-link')
                     .attr('text-anchor', 'middle')
                     .attr('y', baseY + index * 17)
                     .attr('title', children.map((child) => child.name).filter(Boolean).join(', '))
                     .style('font-size', '11px')
                     .style('fill', '#2563eb')
                     .style('cursor', 'pointer')
                     .style('font-weight', '600')
                     .text(label)
                     .on('click', (event) => {
                        event.stopPropagation();
                        const fatherIsInCurrentTree = fatherId &&
                           treeNodeData.some((person) => String(person.dbId) === fatherKey);
                        const canFocusFather = fatherId && (fatherIsInCurrentTree || father?.familyQasba);
                        const targetQasba = fatherIsInCurrentTree
                           ? config.qasba
                           : father?.familyQasba || config.qasba;
                        const targetId = canFocusFather
                           ? father?.id || fatherId
                           : d.data.id || d.data.dbId;
                        if (targetQasba && targetId) {
                           setSection?.(targetQasba, targetId, d.data.dbId);
                        }
                     });
               });
            });

         nodesWithOwnChildren
            .append('text')
            .attr('class', 'toggle-children-link')
            .attr('text-anchor', 'middle')
            .attr('y', (d) => {
               const footerBase = getNodeFooterBaseY(d.data);
               if (d.data.link && !editingTools?.enabled) {
                  return footerBase + 22;
               }
               return footerBase + 4;
            })
            .style('font-size', '11px')
            .style('fill', '#16a34a')
            .style('cursor', 'pointer')
            .style('font-weight', '600')
            .text((d) => (Array.isArray(d.data._children) && d.data._children.length > 0 ? '＋ Expand children' : '－ Collapse children'))
            .on('click', function (event, d) {
               event.stopPropagation();
               if (svgRef.current) {
                  const rect = svgRef.current.getBoundingClientRect();
                  const nodeRect = this.parentNode?.getBoundingClientRect?.();
                  const screenX = nodeRect ? (nodeRect.left + nodeRect.width / 2 - rect.left) : (event.clientX - rect.left);
                  const screenY = nodeRect ? (nodeRect.top + nodeRect.height / 2 - rect.top) : (event.clientY - rect.top);
                  pendingAnchorRef.current = {
                     nodeId: d.data.id,
                     dataRef: d.data,
                     screenX,
                     screenY,
                  };
               }
               if (Array.isArray(d.data.children) && d.data.children.length > 0) {
                  // User is collapsing — remove from expanded set
                  expandedNodeIds.current.delete(d.data.id);
                  d.data._children = d.data.children;
                  delete d.data.children;
               } else if (Array.isArray(d.data._children) && d.data._children.length > 0) {
                  // User is expanding — add to expanded set
                  expandedNodeIds.current.add(d.data.id);
                  d.data.children = d.data._children;
                  delete d.data._children;
               }
               drawTree();
            });

         if (editingTools?.enabled) {
            const actionButtons = [
               {
                  key: 'add-child',
                  label: '+',
                  title: 'Add child',
                  fill: '#16a34a',
                  x: 54,
                  y: -46,
                  onClick: editingTools.onAddChild,
               },
               {
                  key: 'edit',
                  label: 'E',
                  title: 'Edit person',
                  fill: '#2563eb',
                  x: 54,
                  y: -18,
                  onClick: editingTools.onEdit,
               },
               {
                  key: 'delete',
                  label: 'X',
                  title: 'Delete person',
                  fill: '#dc2626',
                  x: 54,
                  y: 10,
                  onClick: editingTools.onDelete,
               }
            ];

            const actionGroups = personNodes
               .filter((d) => d.data?.dbId)
               .append('g')
               .attr('class', 'tree-node-actions');

            actionButtons.forEach((action) => {
               const group = actionGroups
                  .append('g')
                  .attr('class', `tree-node-action tree-node-action--${action.key}`)
                  .attr('transform', `translate(${action.x},${action.y})`)
                  .style('cursor', 'pointer')
                  .on('click', function (event, d) {
                     event.stopPropagation();
                     event.preventDefault();
                     action.onClick?.(d.data);
                  });

               group.append('circle')
                  .attr('r', 10)
                  .style('fill', action.fill)
                  .style('stroke', '#ffffff')
                  .style('stroke-width', '2px');

               group.append('text')
                  .attr('text-anchor', 'middle')
                  .attr('dominant-baseline', 'middle')
                  .style('fill', '#ffffff')
                  .style('font-size', '10px')
                  .style('font-weight', '700')
                  .style('pointer-events', 'none')
                  .text(action.label);

               group.append('title').text(action.title);
            });
         }

         // Node name (split into max 2 lines)
         personNodes.append('text')
            .attr('class', 'node-label')
            .attr('text-anchor', 'middle')
            .attr('y', (d) => isProphetMuhammad(d.data.name) ? 114 : isImportantFigure(d.data) ? 84 : 58)
            .style('font-size', (d) => isProphetMuhammad(d.data.name) ? '18px' : '13px')
            .style('font-weight', (d) => isProphetMuhammad(d.data.name) ? '700' : '600')
            .style('fill', (d) => d.data.isLawald ? '#dc2626' : '#1f2937')
            .each(function (d) {
               const lines = getNodeNameLines(d.data);
               const t = d3.select(this);
               t.selectAll('tspan').data(lines).enter().append('tspan')
                  .attr('x', 0)
                  .attr('dy', (l, i) => (i === 0 ? '0em' : isProphetMuhammad(d.data.name) ? '1.15em' : '1.2em'))
                  .text((l) => l);
            });

         personNodes.filter((d) => d.data.isLawald)
            .append('text')
            .attr('class', 'node-no-children-mark')
            .attr('text-anchor', 'middle')
            .attr('y', (d) => getNodeNoChildY(d.data))
            .style('font-size', '12px')
            .style('font-weight', '700')
            .style('fill', '#dc2626')
            .text('∅ No Children');

         // Node years
         personNodes.append('text')
            .attr('class', 'node-years')
            .attr('text-anchor', 'middle')
            .attr('y', (d) => getNodeBodyBaseY(d.data))
            .text((d) => getNodeYearsText(d.data))
            .style('font-size', '11px');

         // Click handler
         personNodes.on('click', (event, d) => {
            if (!hasMeaningfulProfileData(d.data)) return;
            event.stopPropagation();
            event.preventDefault();
            const rect = svgRef.current.getBoundingClientRect();
            const popupX = event.clientX - rect.left + 20;
            const popupY = event.clientY - rect.top + 20;
            handleNodeClick(d, popupX, popupY);
         });

         // Reset zoom on double-click
         svg.on('dblclick', () => {
            svg.transition().duration(750).call(zoom.transform, d3.zoomIdentity);
         });

         // Highlight the focused person after the tree fully settles.
         // Uses a debounced timer so rapid re-draws don't kill the animation mid-flight.
         if (urlFocusId) {
            clearTimeout(highlightTimerRef.current);
            highlightTimerRef.current = setTimeout(() => {
               if (!svgRef.current) return;
               const childDbIds = new Set(maternalTargetNodes.map((d) => String(d.data.dbId)));
               const highlightedDbIds = new Set([
                  ...(urlTargetNode?.data.dbId ? [String(urlTargetNode.data.dbId)] : []),
                  ...childDbIds
               ]);
               const circles = d3.select(svgRef.current)
                  .selectAll('.node')
                  .filter((d) => d.data && !d.data.isVirtualRoot &&
                     (maternalFocusId
                        ? highlightedDbIds.has(String(d.data.dbId))
                        : String(d.data.id) === String(urlFocusId) ||
                           String(d.data.dbId) === String(urlFocusId)))
                  .select('.node-bg');
               if (circles.empty()) return;

               const links = maternalFocusId
                  ? d3.select(svgRef.current).selectAll('.link').filter((link) =>
                     childDbIds.has(String(link.target.data.dbId)) &&
                     (String(link.source.data.dbId) === String(link.target.data.fatherId) ||
                        String(link.source.data.dbId) === String(link.target.data.motherId))
                  )
                  : d3.select(svgRef.current).selectAll('.link').filter(() => false);

               links
                  .style('stroke', '#22c55e')
                  .style('stroke-width', '3px')
                  .style('filter', 'drop-shadow(0 0 4px rgba(34, 197, 94, 0.8))')
                  .transition().delay(2100).duration(200)
                  .on('end', function () {
                     d3.select(this).style('stroke', null).style('stroke-width', null).style('filter', null);
                  });

               circles.each(function () {
                  const circle = d3.select(this);
                  let pulseCount = 0;
                  const doPulse = () => {
                     if (pulseCount >= 3) {
                        circle.interrupt().style('stroke', null).style('stroke-width', null).style('filter', null);
                        return;
                     }
                     pulseCount++;
                     circle
                        .style('stroke', '#22c55e')
                        .style('stroke-width', '3px')
                        .style('filter', 'drop-shadow(0 0 8px #22c55e) drop-shadow(0 2px 6px rgba(0,0,0,0.12))')
                        .transition().duration(350).ease(d3.easeSinInOut)
                        .style('stroke-width', '10px')
                        .transition().duration(350).ease(d3.easeSinInOut)
                        .style('stroke-width', '3px')
                        .on('end', doPulse);
                  };
                  doPulse();
               });
            }, 400);
         }
      } catch (error) {
         console.error('Error drawing tree:', error);
      }
   }, [config, handleNodeClick, setSection, onLinkedFamilyClick, editingTools]);

   const focusNodeById = useCallback((personId) => {
      if (!rootRef.current || !svgRef.current || !zoomRef.current) return;
      const targetNode = rootRef.current.descendants().find((d) => d.data &&
         (String(d.data.id) === String(personId) || String(d.data.dbId) === String(personId)));
      if (!targetNode) return;

      const width = window.innerWidth - 280;
      const height = window.innerHeight - 140;
      const tx = width / 2 - targetNode.x;
      const ty = height / 2 - targetNode.y;

      d3.select(svgRef.current)
         .transition().duration(750)
         .call(zoomRef.current.transform, d3.zoomIdentity.translate(tx, ty).scale(1));

      zoomTransformRef.current = d3.zoomIdentity.translate(tx, ty).scale(1);

      // Debounced highlight fires after pan settles (800ms = pan duration + buffer)
      clearTimeout(highlightTimerRef.current);
      highlightTimerRef.current = setTimeout(() => {
         if (!svgRef.current) return;
         const circle = d3.select(svgRef.current)
            .selectAll('.node')
            .filter((d) => d.data &&
               (String(d.data.id) === String(personId) || String(d.data.dbId) === String(personId)))
            .select('.node-bg');
         if (circle.empty()) return;
         let pulseCount = 0;
         const MAX_PULSES = 3;
         const doPulse = () => {
            if (pulseCount >= MAX_PULSES) {
               circle.interrupt().style('stroke', null).style('stroke-width', null).style('filter', null);
               return;
            }
            pulseCount++;
            circle
               .style('stroke', '#22c55e')
               .style('stroke-width', '3px')
               .style('filter', 'drop-shadow(0 0 8px #22c55e) drop-shadow(0 2px 6px rgba(0,0,0,0.12))')
               .transition().duration(350).ease(d3.easeSinInOut)
               .style('stroke-width', '10px')
               .transition().duration(350).ease(d3.easeSinInOut)
               .style('stroke-width', '3px')
               .on('end', doPulse);
         };
         doPulse();
      }, 800);
   }, []);

   const getStats = useCallback(() => statsRef.current, []);

   return { svgRef, drawTree, focusNodeById, rootRef, peopleRef, getStats };
}
