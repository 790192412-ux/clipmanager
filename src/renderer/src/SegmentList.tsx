import type { SetStateAction, Dispatch, MouseEventHandler, CSSProperties, MouseEvent as ReactMouseEvent } from 'react';
import { memo, useMemo, useRef, useCallback, useState, useEffect } from 'react';
/* __LUCIDE_IMPORT__ */
import { motion } from 'motion/react';
import { useTranslation, Trans } from 'react-i18next';
import type { DragEndEvent, DragStartEvent, UniqueIdentifier } from '@dnd-kit/core';
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors, DragOverlay } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy, arrayMove, useSortable } from '@dnd-kit/sortable';
import { restrictToVerticalAxis } from '@dnd-kit/modifiers';
import { useVirtualizer } from '@tanstack/react-virtual';
import { CSS } from '@dnd-kit/utilities';
import invariant from 'tiny-invariant';
import prettyBytes from 'pretty-bytes';

import useUserSettings from './hooks/useUserSettings';
import useActionTitle from './hooks/useActionTitle';
import {
  ArrowUpDownIcon,
  CircleCheckIcon,
  CircleIcon,
  FlipHorizontalIcon,
  MinusIcon,
  PlusIcon,
  SaveIcon,
  ScissorsIcon,
  TagIcon,
  XIcon,
} from './custom/lucide-icons';
import { saveColor, darkModeTransition } from './colors';
import { useSegColors } from './contexts';
import { getSegmentTags } from './segments';
import TagEditor, { cancelTagEditOnEscape } from './components/TagEditor';
import InlineRename from './custom/InlineRename';
import LbMenu from './custom/LbMenu';
import type { LbMenuGroup } from './custom/LbMenu';
import SegmentTimeField from './custom/SegmentTimeField';
import SetCutpointButton from './components/SetCutpointButton';
import { getActivePane, setActivePane } from './custom/activePane';
import type { DefiniteSegmentBase, FormatTimecode, GetFrameCount, InverseCutSegment, SegmentBase, SegmentTags, SegmentToExport, StateSegment } from './types';
import type { UseSegments } from './hooks/useSegments';
import * as Dialog from './components/Dialog';
import { DialogButton } from './components/Button';
import getSwal, { errorToast } from './swal';


// eslint-disable-next-line react/display-name
const Segment = memo(({
  seg,
  index,
  isActive,
  dragging,
  formatTimecode,
  parseTimecode,
  onEditSegmentTime,
  getFrameCount,
  updateSegOrder,
  onClick,
  onRemoveWholeWithUndo,
  onQuickExport,
  onReorderPress,
  onStartRename,
  onStartBatchRename,
  onSubmitRename,
  onCancelRename,
  maxLabelLength,
  batchRenameCount,
  isEditing,
  isRenameSelected,
  selected,
  hasSelection,
  onSelectSingleSegment,
  onToggleSegmentSelected,
  onDeselectAllSegments,
  onSelectSegmentsByLabel,
  onSelectSegmentsByExpr,
  onSelectAllMarkers,
  onSelectAllSegments,
  onMutateSegmentsByExpr,
  jumpSegStart,
  jumpSegEnd,
  addSegment,
  onEditSegmentTags,
  onExtractSegmentsFramesAsImages,
  onExtractSelectedSegmentsFramesAsImages,
  onInvertSelectedSegments,
  onDuplicateSegmentClick,
  getSegEstimatedSize,
}: {
  seg: StateSegment | InverseCutSegment,
  index: number,
  isActive?: boolean | undefined,
  dragging?: boolean | undefined,
  formatTimecode: FormatTimecode,
  parseTimecode: ParseTimecode,
  onEditSegmentTime: (segmentIndex: number, type: 'start' | 'end', seconds: number) => boolean,
  getFrameCount: GetFrameCount,
  updateSegOrder: UseSegments['updateSegOrder'],
  onClick: (i: number, event: ReactMouseEvent) => void,
  onRemoveWholeWithUndo: () => void,
  onQuickExport: () => void,
  onReorderPress: (i: number) => Promise<void>,
  onStartRename: () => void,
  onStartBatchRename: () => void,
  onSubmitRename: (value: string) => Promise<boolean> | boolean,
  onCancelRename: () => void,
  maxLabelLength: number,
  batchRenameCount: number,
  isEditing: boolean,
  isRenameSelected: boolean,
  selected: boolean | undefined,
  hasSelection: boolean,
  onSelectSingleSegment: UseSegments['selectOnlySegment'],
  onToggleSegmentSelected: UseSegments['toggleSegmentSelected'],
  onDeselectAllSegments: UseSegments['deselectAllSegments'],
  onSelectSegmentsByLabel: UseSegments['selectSegmentsByLabel'],
  onSelectSegmentsByExpr: UseSegments['selectSegmentsByExpr'],
  onSelectAllMarkers: UseSegments['selectAllMarkers'],
  onSelectAllSegments: UseSegments['selectAllSegments'],
  onMutateSegmentsByExpr: UseSegments['mutateSegmentsByExpr'],
  jumpSegStart: (i: number) => void,
  jumpSegEnd: (i: number) => void,
  addSegment: UseSegments['addSegment'],
  onEditSegmentTags: (i: number) => void,
  onExtractSegmentsFramesAsImages: (segments: Pick<SegmentBase, 'start' | 'end'>[]) => Promise<void>,
  onExtractSelectedSegmentsFramesAsImages: () => void,
  onInvertSelectedSegments: UseSegments['invertSelectedSegments'],
  onDuplicateSegmentClick: UseSegments['duplicateSegment'],
  getSegEstimatedSize: UseSegments['getSegEstimatedSize'],
}) => {
  const { invertCutSegments, darkMode } = useUserSettings();
  const { t } = useTranslation();
  const { getSegColor } = useSegColors();

  const ref = useRef<HTMLDivElement | null>(null);

  const [menuAt, setMenuAt] = useState<{ x: number, y: number }>();

  const menuGroups = useMemo<LbMenuGroup[]>(() => {
    if (invertCutSegments) return [];

    const updateOrder = (dir: number) => updateSegOrder(index, index + dir);
    const item = (label: string, onSelect: () => void) => ({ label, onSelect, hideIconSlot: true });

    const moreGroups: LbMenuGroup[] = [
      {
        items: [
          item(t('Add segment'), addSegment),
          item(t('Select all segments'), () => onSelectAllSegments()),
          item(t('Deselect all segments'), () => onDeselectAllSegments()),
          item(t('Select all markers'), () => onSelectAllMarkers()),
          item(t('Invert selected segments'), () => onInvertSelectedSegments()),
        ],
      },
      {
        items: [
          item(t('Select segments by label'), () => onSelectSegmentsByLabel()),
          item(t('Select segments by expression'), () => onSelectSegmentsByExpr()),
          item(t('Edit segments by expression'), () => onMutateSegmentsByExpr()),
        ],
      },
      {
        items: [
          item(t('Label selected segments'), onStartBatchRename),
          item(t('Change segment order'), () => onReorderPress(index)),
          item(t('Increase segment order'), () => updateOrder(1)),
          item(t('Decrease segment order'), () => updateOrder(-1)),
          item(t('Extract frames from selected segments as image files'), onExtractSelectedSegmentsFramesAsImages),
        ],
      },
    ];

    return [
      { items: [item(t('Quick export'), onQuickExport)] },
      { items: [item(t('Jump to start time'), () => jumpSegStart(index)), item(t('Jump to end time'), () => jumpSegEnd(index))] },
      {
        items: [
          item(t('Label segment'), onStartRename),
          item(t('Duplicate segment'), () => onDuplicateSegmentClick(seg)),
          item(t('Delete segment'), onRemoveWholeWithUndo),
        ],
      },
      { items: [item(t('Select only this segment'), () => onSelectSingleSegment(seg))] },
      {
        items: [
          item(t('Segment tags'), () => onEditSegmentTags(index)),
          item(t('Extract segment frames as image files'), () => onExtractSegmentsFramesAsImages([seg])),
        ],
      },
      { items: [{ label: t('More…'), submenu: moreGroups, hideIconSlot: true }] },
    ];
  }, [invertCutSegments, t, onQuickExport, onRemoveWholeWithUndo, addSegment, onExtractSelectedSegmentsFramesAsImages, updateSegOrder, index, jumpSegStart, jumpSegEnd, onStartRename, onStartBatchRename, onDuplicateSegmentClick, seg, onSelectSingleSegment, onSelectAllSegments, onDeselectAllSegments, onSelectAllMarkers, onSelectSegmentsByLabel, onSelectSegmentsByExpr, onInvertSelectedSegments, onMutateSegmentsByExpr, onReorderPress, onEditSegmentTags, onExtractSegmentsFramesAsImages]);

  const handleContextMenu = useCallback((event: ReactMouseEvent<HTMLDivElement>) => {
    if (invertCutSegments) return;
    event.preventDefault();
    event.stopPropagation();
    setActivePane('segments');
    setMenuAt({ x: event.clientX, y: event.clientY });
  }, [invertCutSegments]);

  const duration = useMemo(() => (seg.end == null ? undefined : seg.end - seg.start), [seg]);
  const estimatedSize = useMemo(() => getSegEstimatedSize(seg), [getSegEstimatedSize, seg]);

  const timeStr = useMemo(() => (
    seg.end == null
      ? formatTimecode({ seconds: seg.start })
      : `${formatTimecode({ seconds: seg.start })} - ${formatTimecode({ seconds: seg.end })}`
  ), [formatTimecode, seg]);

  function renderNumber() {
    if (invertCutSegments || !('segColorIndex' in seg)) {
      return <SaveIcon style={{ color: saveColor, marginRight: '.2em', verticalAlign: 'middle' }} size={14} />;
    }

    const segColor = getSegColor(seg);
    const color = segColor.desaturate(0.35).lightness(darkMode ? 62 : 42);

    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, marginRight: 6, flexShrink: 0 }}>
        <span
          style={{
            width: 6,
            height: 6,
            borderRadius: 999,
            background: color.string(),
            boxShadow: isActive ? `0 0 0 2px ${color.alpha(0.3).string()}` : undefined,
          }}
        />
        <span style={{ fontSize: 11, lineHeight: '16px', color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
          {index + 1}
        </span>
      </span>
    );
  }

  const onDoubleClick = useCallback(() => {
    if (invertCutSegments) return;
    jumpSegStart(index);
  }, [index, invertCutSegments, jumpSegStart]);

  const CheckIcon = selected ? CircleCheckIcon : CircleIcon;

  const onToggleSegmentSelectedClick = useCallback<MouseEventHandler>((e) => {
    e.stopPropagation();
    setActivePane('segments');
    onToggleSegmentSelected(seg);
  }, [onToggleSegmentSelected, seg]);

  const cursor = invertCutSegments ? undefined : (dragging ? 'grabbing' : 'grab');

  const tags = useMemo(() => getSegmentTags('tags' in seg ? seg : {}), [seg]);
  const isMarker = seg.end == null;
  const isInitial = 'initial' in seg && seg.initial === true;

  const handleSegmentClick = useCallback<MouseEventHandler<HTMLDivElement>>((e) => {
    e.currentTarget.blur();
    setActivePane('segments');
    if (!invertCutSegments && !isEditing) onClick(index, e);
  }, [index, invertCutSegments, isEditing, onClick]);

  const handleDraggableClick = useCallback<MouseEventHandler<HTMLDivElement>>((e) => {
    e.currentTarget.blur();
  }, []);

  const sortable = useSortable({
    id: seg.segId,
    transition: {
      duration: 150,
      easing: 'ease-in-out',
    },
    disabled: invertCutSegments,
  });

  const style = useMemo<CSSProperties>(() => {
    const transitions = [
      ...(sortable.transition ? [sortable.transition] : []),
      'opacity 100ms ease-out',
    ];
    return {
      visibility: sortable.isDragging ? 'hidden' : undefined,
      padding: '8px 10px',
      margin: '2px 0',
      boxSizing: 'border-box',
      originY: 0,
      position: 'relative',
      transform: CSS.Transform.toString(sortable.transform),
      transition: transitions.length > 0 ? transitions.join(', ') : undefined,
      background: isActive
        ? 'color-mix(in srgb, var(--interactive-accent) 8%, var(--background-primary))'
        : 'var(--background-primary)',
      border: `1px solid ${isActive ? 'var(--interactive-accent)' : 'var(--background-modifier-border)'}`,
      borderLeftWidth: isActive ? 3 : 1,
      borderRadius: 8,
      boxShadow: isRenameSelected ? 'inset 0 0 0 1px var(--interactive-accent)' : undefined,
      opacity: hasSelection && !selected && !invertCutSegments ? 0.72 : undefined,
    };
  }, [hasSelection, invertCutSegments, isActive, isRenameSelected, selected, sortable.isDragging, sortable.transform, sortable.transition]);

  const setRef = useCallback((node: HTMLDivElement | null) => {
    sortable.setNodeRef(node);
    ref.current = node;
  }, [sortable]);

  return (
    <div
      ref={setRef}
      role="button"
      onClick={handleSegmentClick}
      onContextMenu={handleContextMenu}
      onDoubleClick={onDoubleClick}
      style={style}
      className="segment-list-entry"
    >
      <div
        // eslint-disable-next-line react/jsx-props-no-spreading
        {...sortable.attributes}
        // eslint-disable-next-line react/jsx-props-no-spreading
        {...sortable.listeners}
        role="button"
        tabIndex={-1}
        style={{ cursor, color: 'var(--text-normal)', marginBottom: duration != null ? 6 : undefined, display: 'flex', alignItems: 'center', height: 18 }}
        onClick={handleDraggableClick}
      >
        {renderNumber()}
        <span style={{ cursor, fontSize: `${Math.min(1, 26 / timeStr.length) * 12}px`, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums', display: 'inline-flex', alignItems: 'center', gap: 2 }}>
          <SegmentTimeField
            value={seg.start}
            disabled={invertCutSegments}
            formatTimecode={formatTimecode}
            parseTimecode={parseTimecode}
            onCommit={(seconds) => onEditSegmentTime(index, 'start', seconds)}
          />
          {seg.end != null && (
            <>
              <span>-</span>
              <SegmentTimeField
                value={seg.end}
                disabled={invertCutSegments}
                formatTimecode={formatTimecode}
                parseTimecode={parseTimecode}
                onCommit={(seconds) => onEditSegmentTime(index, 'end', seconds)}
              />
            </>
          )}
        </span>
        {isMarker && <span className="lb-segment-kind">{t('Marker')}</span>}
        {isInitial && <span className="lb-segment-kind">{t('Whole file')}</span>}
      </div>

      {isEditing ? (
        <div className="lb-segment-rename-row">
          <InlineRename
            initialValue={batchRenameCount > 1 ? '' : ('name' in seg ? seg.name : '')}
            maxLength={maxLabelLength}
            placeholder={t('Label segment')}
            onSubmit={onSubmitRename}
            onCancel={onCancelRename}
          />
          {batchRenameCount > 1 ? (
            <span className="lb-segment-rename-hint">
              {t('Will rename {{count}} selected segments', { count: batchRenameCount })}
            </span>
          ) : ((isMarker || isInitial) && (
            <span className="lb-segment-rename-hint">
              {t('This segment is not exported, so its name will not affect output file names.')}
            </span>
          ))}
        </div>
      ) : (
        <>
          {'name' in seg && seg.name && (
            <span
              className="lb-segment-name"
              title={t('Double-click to rename')}
              onDoubleClick={(event) => { event.stopPropagation(); onStartRename(); }}
            >
              {seg.name}
            </span>
          )}
          {Object.entries(tags).map(([name, value]) => (
            <span style={{ fontSize: 11, backgroundColor: 'var(--background-modifier-hover)', color: 'var(--text-muted)', borderRadius: 4, padding: '1px 5px', marginRight: 3 }} key={name}>{name}:<b>{value}</b></span>
          ))}
        </>
      )}

      {duration != null && (
        <div style={{ marginTop: 2, fontSize: 11, lineHeight: '16px', color: 'var(--text-muted)' }}>
          <span>{t('Duration')} {formatTimecode({ seconds: duration, shorten: true })}</span>
          <span>
            {' · '}
            <Trans>{{ durationMsFormatted: Math.floor(duration * 1000) }} ms</Trans>
            <span>, <Trans>{{ frameCount: (duration && getFrameCount(duration)) ?? '?' }} frames</Trans></span>
            {estimatedSize != null && (
              <span>
                , ~{prettyBytes(estimatedSize, { space: false, maximumFractionDigits: 1, minimumFractionDigits: 0 })}
              </span>
            )}
          </span>
        </div>
      )}

      {!invertCutSegments && selected != null && (
        <div style={{ position: 'absolute', right: 6, bottom: 6 }}>
          <CheckIcon className="selected" size={18} color="var(--text-accent)" onClick={onToggleSegmentSelectedClick} />
        </div>
      )}

      {menuAt != null && (
        <LbMenu x={menuAt.x} y={menuAt.y} groups={menuGroups} onClose={() => setMenuAt(undefined)} />
      )}
    </div>
  );
});

function SegmentList({
  width,
  formatTimecode,
  parseTimecode,
  cutSegments,
  inverseCutSegments,
  getFrameCount,
  onSegClick,
  currentSegIndex,
  updateSegOrder,
  updateSegOrders,
  addSegment,
  removeSegment,
  onRemoveWholeWithUndo,
  onQuickExportForIndex,
  draftCut,
  onClearDraft,
  exportSegments,
  setCutStart,
  setCutEnd,
  fileDuration,
  onLabelSegment,
  firstSegmentAtCursor,
  splitCurrentSegment,
  selectedSegments,
  onSelectSingleSegment,
  onToggleSegmentSelected,
  onReplaceSelectedSegments,
  onDeselectAllSegments,
  onSelectAllSegments,
  onSelectSegmentsByLabel,
  onSelectSegmentsByExpr,
  onMutateSegmentsByExpr,
  onSelectAllMarkers,
  onExtractSegmentsFramesAsImages,
  onExtractSelectedSegmentsFramesAsImages,
  onInvertSelectedSegments,
  onDuplicateSegmentClick,
  onRenameSegments,
  maxLabelLength,
  jumpSegStart,
  jumpSegEnd,
  updateSegAtIndex,
  editingSegmentTags,
  editingSegmentTagsSegmentIndex,
  setEditingSegmentTags,
  setEditingSegmentTagsSegmentIndex,
  onEditSegmentTags,
  getSegEstimatedSize,
}: {
  width: number,
  formatTimecode: FormatTimecode,
  parseTimecode: ParseTimecode,
  cutSegments: StateSegment[],
  inverseCutSegments: InverseCutSegment[],
  getFrameCount: GetFrameCount,
  onSegClick: (index: number) => void,
  currentSegIndex: number,
  updateSegOrder: UseSegments['updateSegOrder'],
  updateSegOrders: UseSegments['updateSegOrders'],
  addSegment: UseSegments['addSegment'],
  removeSegment: UseSegments['removeSegment'],
  onRemoveWholeWithUndo: (index: number) => void,
  onQuickExportForIndex: (index: number) => void,
  draftCut: { start?: number, end?: number } | undefined,
  onClearDraft: () => void,
  exportSegments: SegmentToExport[],
  setCutStart: () => void,
  setCutEnd: () => void,
  fileDuration: number,
  onLabelSegment: UseSegments['labelSegment'],
  firstSegmentAtCursor: StateSegment | undefined,
  splitCurrentSegment: UseSegments['splitCurrentSegment'],
  selectedSegments: DefiniteSegmentBase[],
  onSelectSingleSegment: UseSegments['selectOnlySegment'],
  onToggleSegmentSelected: UseSegments['toggleSegmentSelected'],
  onReplaceSelectedSegments: UseSegments['replaceSelectedSegments'],
  onDeselectAllSegments: UseSegments['deselectAllSegments'],
  onSelectAllSegments: UseSegments['selectAllSegments'],
  onSelectSegmentsByLabel: UseSegments['selectSegmentsByLabel'],
  onSelectSegmentsByExpr: UseSegments['selectSegmentsByExpr'],
  onSelectAllMarkers: UseSegments['selectAllMarkers'],
  onMutateSegmentsByExpr: UseSegments['mutateSegmentsByExpr'],
  onExtractSegmentsFramesAsImages: (segments: Pick<SegmentBase, 'start' | 'end'>[]) => Promise<void>,
  onExtractSelectedSegmentsFramesAsImages: () => void,
  onInvertSelectedSegments: UseSegments['invertSelectedSegments'],
  onDuplicateSegmentClick: UseSegments['duplicateSegment'],
  onRenameSegments: UseSegments['renameSegments'],
  maxLabelLength: number,
  jumpSegStart: (index: number) => void,
  jumpSegEnd: (index: number) => void,
  updateSegAtIndex: UseSegments['updateSegAtIndex'],
  editingSegmentTags: SegmentTags | undefined,
  editingSegmentTagsSegmentIndex: number | undefined,
  setEditingSegmentTags: Dispatch<SetStateAction<SegmentTags | undefined>>,
  setEditingSegmentTagsSegmentIndex: Dispatch<SetStateAction<number | undefined>>,
  onEditSegmentTags: (index: number) => void,
  getSegEstimatedSize: UseSegments['getSegEstimatedSize'],
}) {
  const { t } = useTranslation();
  const [draggingId, setDraggingId] = useState<UniqueIdentifier | undefined>();

  const { invertCutSegments, simpleMode, springAnimation } = useUserSettings();
  const actionTitle = useActionTitle();

  const hasSelection = selectedSegments.length > 0;
  const segmentsTotal = useMemo(() => exportSegments.reduce((acc, seg) => (seg.end == null ? 0 : seg.end - seg.start) + acc, 0), [exportSegments]);

  const segmentsOrInverse: (InverseCutSegment | StateSegment)[] = invertCutSegments ? inverseCutSegments : cutSegments;

  const onEditSegmentTime = useCallback((index: number, type: 'start' | 'end', seconds: number) => {
    if (invertCutSegments) return false;
    const seg = cutSegments[index];
    if (seg == null) return false;

    const clamped = Math.max(0, Math.min(seconds, fileDuration));
    if (type === 'start') {
      if (seg.end != null && clamped >= seg.end) {
        errorToast(t('Segment start time must precede end time'));
        return false;
      }
      updateSegAtIndex(index, { start: clamped });
    } else {
      if (clamped <= seg.start) {
        errorToast(t('Segment start time must precede end time'));
        return false;
      }
      updateSegAtIndex(index, { end: clamped });
    }
    return true;
  }, [cutSegments, fileDuration, invertCutSegments, t, updateSegAtIndex]);

  const [editingSegmentId, setEditingSegmentId] = useState<string>();
  const [renameBatch, setRenameBatch] = useState(false);
  const [renameAnchorIndex, setRenameAnchorIndex] = useState<number>();

  const renameSelectedIndices = useMemo(
    () => segmentsOrInverse.flatMap((seg, index) => ('selected' in seg && seg.selected ? [index] : [])),
    [segmentsOrInverse],
  );

  const handleRowClick = useCallback((index: number, event: ReactMouseEvent) => {
    onSegClick(index);
    if (invertCutSegments) return;
    const seg = segmentsOrInverse[index];
    if (seg == null) return;

    if (event.shiftKey && renameAnchorIndex != null) {
      const [start, end] = renameAnchorIndex <= index ? [renameAnchorIndex, index] : [index, renameAnchorIndex];
      const rangeSegs: { segId: string }[] = [];
      for (let i = start; i <= end; i += 1) {
        const rangeSeg = segmentsOrInverse[i];
        if (rangeSeg != null) rangeSegs.push(rangeSeg);
      }
      onReplaceSelectedSegments(rangeSegs);
      return;
    }

    if (event.ctrlKey || event.metaKey) {
      onToggleSegmentSelected(seg);
      setRenameAnchorIndex(index);
      return;
    }

    onSelectSingleSegment(seg);
    setRenameAnchorIndex(index);
  }, [invertCutSegments, onSegClick, onReplaceSelectedSegments, onSelectSingleSegment, onToggleSegmentSelected, renameAnchorIndex, segmentsOrInverse]);

  const handleListBlankClick = useCallback((event: ReactMouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (target.closest('.segment-list-entry, .segment-footer, button, input, textarea, [role="button"]')) return;
    if (draftCut != null) onClearDraft();
    else if (selectedSegments.length > 0) onDeselectAllSegments();
  }, [draftCut, onClearDraft, onDeselectAllSegments, selectedSegments.length]);

  const getRenameTargetIndex = useCallback(() => {
    if (invertCutSegments) return undefined;
    if (renameSelectedIndices.length === 0) return undefined;
    return renameSelectedIndices.includes(currentSegIndex) ? currentSegIndex : renameSelectedIndices[0];
  }, [currentSegIndex, invertCutSegments, renameSelectedIndices]);

  const startRenameAtIndex = useCallback((index?: number, batchOverride?: boolean) => {
    const targetIndex = index ?? getRenameTargetIndex();
    if (targetIndex == null) return;
    const seg = segmentsOrInverse[targetIndex];
    if (seg == null || !('selected' in seg)) return;
    setActivePane('segments');
    if (seg.name.includes('\n')) {
      onLabelSegment(targetIndex).catch(() => undefined);
      return;
    }
    setRenameBatch(batchOverride ?? (index == null && renameSelectedIndices.length > 1));
    setEditingSegmentId(seg.segId);
  }, [getRenameTargetIndex, onLabelSegment, renameSelectedIndices.length, segmentsOrInverse]);

  const cancelRename = useCallback(() => {
    setEditingSegmentId(undefined);
    setRenameBatch(false);
  }, []);

  const submitRename = useCallback((value: string) => {
    const targetSeg = segmentsOrInverse.find((seg): seg is StateSegment => 'selected' in seg && seg.segId === editingSegmentId);
    if (targetSeg == null) return false;

    const batchSegs = renameBatch && renameSelectedIndices.length > 1
      ? renameSelectedIndices.flatMap((index) => {
        const seg = segmentsOrInverse[index];
        return seg != null && 'selected' in seg ? [seg] : [];
      })
      : [targetSeg];

    const base = value.trim();
    const labels: Record<string, string> = {};

    if (batchSegs.length > 1) {
      const pad = Math.max(2, String(batchSegs.length).length);
      const cleanBase = base.replace(/[-\s]+$/u, '');
      batchSegs.forEach((seg, index) => {
        labels[seg.segId] = cleanBase === '' ? '' : `${cleanBase}-${String(index + 1).padStart(pad, '0')}`;
      });
    } else {
      labels[targetSeg.segId] = base;
    }

    onRenameSegments(labels);
    setEditingSegmentId(undefined);
    setRenameBatch(false);
    return true;
  }, [editingSegmentId, onRenameSegments, renameBatch, renameSelectedIndices, segmentsOrInverse]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'F2' || editingSegmentId != null) return;
      if (invertCutSegments || getActivePane() !== 'segments') return;
      if (document.querySelector('.lb-settings, .lb-file-picker, .modal-container, [role="dialog"]')) return;
      const element = document.activeElement;
      if (element instanceof HTMLElement && (element.tagName === 'INPUT' || element.tagName === 'TEXTAREA' || element.isContentEditable)) return;
      event.preventDefault();
      startRenameAtIndex();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editingSegmentId, invertCutSegments, startRenameAtIndex]);

  // 右栏获得焦点时，↑/↓ 同时移动片段和预命名选择，保证随后 F2 改的是当前行
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      if (editingSegmentId != null || invertCutSegments) return;
      if (getActivePane() !== 'segments') return;
      if (document.querySelector('.lb-settings, .lb-file-picker, .modal-container, [role="dialog"]')) return;
      const element = document.activeElement;
      if (element instanceof HTMLElement && (element.tagName === 'INPUT' || element.tagName === 'TEXTAREA' || element.isContentEditable)) return;
      if (segmentsOrInverse.length === 0) return;

      const direction = event.key === 'ArrowDown' ? 1 : -1;
      const nextIndex = currentSegIndex < 0
        ? (direction > 0 ? 0 : segmentsOrInverse.length - 1)
        : Math.max(0, Math.min(segmentsOrInverse.length - 1, currentSegIndex + direction));
      const nextSeg = segmentsOrInverse[nextIndex];
      if (nextSeg == null) return;

      if (event.shiftKey) {
        const anchor = renameAnchorIndex ?? (currentSegIndex >= 0 ? currentSegIndex : nextIndex);
        const [start, end] = anchor <= nextIndex ? [anchor, nextIndex] : [nextIndex, anchor];
        const rangeSegs: { segId: string }[] = [];
        for (let i = start; i <= end; i += 1) {
          const rangeSeg = segmentsOrInverse[i];
          if (rangeSeg != null) rangeSegs.push(rangeSeg);
        }
        onReplaceSelectedSegments(rangeSegs);
        setRenameAnchorIndex(anchor);
      } else {
        onSelectSingleSegment(nextSeg);
        setRenameAnchorIndex(nextIndex);
      }

      onSegClick(nextIndex);
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [currentSegIndex, editingSegmentId, invertCutSegments, onReplaceSelectedSegments, onSegClick, onSelectSingleSegment, renameAnchorIndex, segmentsOrInverse]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || editingSegmentId != null) return;
      if (getActivePane() !== 'segments') return;
      if (document.querySelector('.lb-settings, .lb-file-picker, .modal-container, [role="dialog"]')) return;
      const element = document.activeElement;
      if (element instanceof HTMLElement && (element.tagName === 'INPUT' || element.tagName === 'TEXTAREA' || element.isContentEditable)) return;
      if (draftCut != null) onClearDraft();
      else if (selectedSegments.length > 0) onDeselectAllSegments();
      else return;
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [draftCut, editingSegmentId, onClearDraft, onDeselectAllSegments, selectedSegments.length]);

  useEffect(() => () => {
    if (getActivePane() === 'segments') setActivePane('files');
  }, []);

  const sortableList = useMemo(() => segmentsOrInverse.map((seg) => ({ id: seg.segId, seg })), [segmentsOrInverse]);

  const isOnlyMarkers = useMemo(() => segmentsOrInverse.length > 0 && segmentsOrInverse.every((seg) => seg.end == null), [segmentsOrInverse]);

  function getHeader() {
    if (segmentsOrInverse.length === 0) {
      if (invertCutSegments) {
        return (
          <Trans>You have enabled the &quot;invert segments&quot; mode <FlipHorizontalIcon style={{ verticalAlign: 'middle' }} /> which will cut away selected segments instead of keeping them. But there is no space between any segments, or at least two segments are overlapping. This would not produce any output. Either make room between segments or click the Yinyang <FlipHorizontalIcon style={{ verticalAlign: 'middle' }} /> symbol below to disable this mode. Alternatively you may combine overlapping segments from the menu.</Trans>
        );
      }
      return t('No segments to export.');
    }

    if (isOnlyMarkers) {
      return t('Markers:');
    }
    return t('Segments to export:');
  }

  const onReorderSegs = useCallback(async (index: number) => {
    if (cutSegments.length < 2) return;
    const { value } = await getSwal().Swal.fire({
      title: `${t('Change order of segment')} ${index + 1}`,
      text: t('Please enter a number from 1 to {{n}} to be the new order for the current segment', { n: cutSegments.length }),
      input: 'text',
      inputValue: index + 1,
      showCancelButton: true,
      inputValidator: (v) => {
        const parsed = parseInt(v, 10);
        return Number.isNaN(parsed) || parsed > cutSegments.length || parsed < 1 ? t('Invalid number entered') : undefined;
      },
    });

    if (value) {
      const newOrder = parseInt(value, 10);
      updateSegOrder(index, newOrder - 1);
    }
  }, [cutSegments.length, t, updateSegOrder]);

  function renderFooter() {
    return (
      <div className="segment-footer no-user-select">
        <div className="segment-footer-actions">
          <SetCutpointButton
            currentCutSeg={cutSegments[currentSegIndex]}
            side="start"
            onClick={setCutStart}
            title={actionTitle(t('Start current segment at current time'), 'setCutStart')}
          />

          <SetCutpointButton
            currentCutSeg={cutSegments[currentSegIndex]}
            side="end"
            onClick={setCutEnd}
            title={actionTitle(t('End current segment at current time'), 'setCutEnd')}
          />

          <button
            type="button"
            className="clickable-icon"
            title={actionTitle(t('Add segment'), 'addSegment')}
            onClick={addSegment}
          >
            <PlusIcon size={16} />
          </button>

          <button
            type="button"
            className="clickable-icon"
            title={actionTitle(t('Remove cutpoint from segment {{segmentNumber}}', { segmentNumber: currentSegIndex + 1 }), 'removeCurrentCutpoint')}
            disabled={cutSegments.length === 0}
            onClick={() => removeSegment(currentSegIndex)}
          >
            <MinusIcon size={16} />
          </button>

          {!invertCutSegments && !simpleMode && (
            <>
              <button
                type="button"
                className="clickable-icon"
                title={actionTitle(t('Change segment order'), 'reorderSegsByStartTime')}
                disabled={cutSegments.length < 2}
                onClick={() => onReorderSegs(currentSegIndex)}
              >
                <ArrowUpDownIcon size={16} />
              </button>

              <button
                type="button"
                className="clickable-icon"
                title={`${t('Label segment')} (F2)`}
                disabled={cutSegments.length === 0}
                onClick={() => startRenameAtIndex()}
              >
                <TagIcon size={16} />
              </button>
            </>
          )}

          <button
            type="button"
            className="clickable-icon"
            title={actionTitle(t('Split segment at cursor'), 'splitCurrentSegment')}
            disabled={!firstSegmentAtCursor}
            onClick={splitCurrentSegment}
          >
            <ScissorsIcon size={16} />
          </button>
        </div>

        <div className="segment-footer-total">
          <span>{t('Segments total:')}</span>
          <span>{formatTimecode({ seconds: segmentsTotal })}</span>
        </div>
      </div>
    );
  }

  const [editingTag, setEditingTag] = useState<string>();

  const onTagsChange = useCallback((keyValues: Record<string, string>) => setEditingSegmentTags((existingTags) => ({
    ...existingTags,
    ...keyValues,
  })), [setEditingSegmentTags]);

  const onTagReset = useCallback((tag: string) => setEditingSegmentTags((tags) => {
    invariant(tags != null);
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { [tag]: _deleted, ...rest } = tags;
    return rest;
  }), [setEditingSegmentTags]);

  const onSegmentTagsCloseComplete = useCallback(() => {
    setEditingSegmentTagsSegmentIndex(undefined);
    setEditingSegmentTags(undefined);
  }, [setEditingSegmentTags, setEditingSegmentTagsSegmentIndex]);

  const onSegmentTagsConfirm = useCallback(() => {
    invariant(editingSegmentTagsSegmentIndex != null);
    updateSegAtIndex(editingSegmentTagsSegmentIndex, { tags: editingSegmentTags });
    onSegmentTagsCloseComplete();
  }, [editingSegmentTags, editingSegmentTagsSegmentIndex, onSegmentTagsCloseComplete, updateSegAtIndex]);

  const scrollerRef = useRef<HTMLDivElement>(null);

  const sensors = useSensors(useSensor(PointerSensor, {
    activationConstraint: {
      distance: 10,
    },
  }));

  // todo https://github.com/TanStack/virtual/issues/1119
  // eslint-disable-next-line react-hooks/incompatible-library
  const rowVirtualizer = useVirtualizer({
    count: sortableList.length,
    gap: 7,
    getScrollElement: () => scrollerRef.current,
    estimateSize: () => 66, // todo this probably needs to be changed if the segment height changes
    overscan: 5,
    getItemKey: (index) => sortableList[index]!.id,
  });

  useEffect(() => {
    if (invertCutSegments || currentSegIndex < 0) return;
    rowVirtualizer.scrollToIndex(currentSegIndex, { behavior: 'smooth', align: 'auto' });
  }, [currentSegIndex, invertCutSegments, rowVirtualizer]);

  const handleDragStart = (event: DragStartEvent) => {
    setDraggingId(event.active.id);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setDraggingId(undefined);
    const { active, over } = event;
    if (over != null && active.id !== over?.id) {
      const ids = sortableList.map((s) => s.id);
      const oldIndex = ids.indexOf(active.id as string);
      const newIndex = ids.indexOf(over.id as string);
      const newList = arrayMove(sortableList, oldIndex, newIndex);
      updateSegOrders(newList.map((item) => item.id));
    }
  };

  const draggingSeg = useMemo(() => sortableList.find((s) => s.id === draggingId), [sortableList, draggingId]);

  function renderSegment({ seg, index, selected, isActive, dragging }: {
    seg: StateSegment | InverseCutSegment,
    index: number,
    selected?: boolean,
    isActive?: boolean,
    dragging?: boolean,
  }) {
    return (
      <Segment
        seg={seg}
        index={index}
        isActive={isActive}
        dragging={dragging}
        selected={selected}
        hasSelection={hasSelection}
        onClick={handleRowClick}
        addSegment={addSegment}
        onRemoveWholeWithUndo={() => onRemoveWholeWithUndo(index)}
        onQuickExport={() => onQuickExportForIndex(index)}
        onReorderPress={onReorderSegs}
        onStartRename={() => startRenameAtIndex(index, false)}
        onStartBatchRename={() => startRenameAtIndex(undefined, true)}
        onSubmitRename={submitRename}
        onCancelRename={cancelRename}
        maxLabelLength={maxLabelLength}
        batchRenameCount={renameBatch ? renameSelectedIndices.length : 1}
        isEditing={editingSegmentId != null && 'segId' in seg && seg.segId === editingSegmentId}
        isRenameSelected={!invertCutSegments && selected === true}
        jumpSegStart={jumpSegStart}
        jumpSegEnd={jumpSegEnd}
        updateSegOrder={updateSegOrder}
        getFrameCount={getFrameCount}
        formatTimecode={formatTimecode}
        parseTimecode={parseTimecode}
        onEditSegmentTime={onEditSegmentTime}
        onSelectSingleSegment={onSelectSingleSegment}
        onToggleSegmentSelected={onToggleSegmentSelected}
        onDeselectAllSegments={onDeselectAllSegments}
        onSelectAllSegments={onSelectAllSegments}
        onEditSegmentTags={onEditSegmentTags}
        onSelectSegmentsByLabel={onSelectSegmentsByLabel}
        onSelectSegmentsByExpr={onSelectSegmentsByExpr}
        onMutateSegmentsByExpr={onMutateSegmentsByExpr}
        onExtractSegmentsFramesAsImages={onExtractSegmentsFramesAsImages}
        onExtractSelectedSegmentsFramesAsImages={onExtractSelectedSegmentsFramesAsImages}
        onSelectAllMarkers={onSelectAllMarkers}
        onInvertSelectedSegments={onInvertSelectedSegments}
        onDuplicateSegmentClick={onDuplicateSegmentClick}
        getSegEstimatedSize={getSegEstimatedSize}
      />
    );
  }

  return (
    <>
      <Dialog.Root open={editingSegmentTagsSegmentIndex != null} onOpenChange={(open) => !open && onSegmentTagsCloseComplete()}>
        <Dialog.Portal>
          <Dialog.Overlay />
          <Dialog.Content style={{ width: '40em' }} aria-describedby={undefined} onEscapeKeyDown={cancelTagEditOnEscape(editingTag, setEditingTag)}>
            <Dialog.Title>{t('Edit segment tags')}</Dialog.Title>

            <TagEditor customTags={editingSegmentTags} editingTag={editingTag} setEditingTag={setEditingTag} onTagsChange={onTagsChange} onTagReset={onTagReset} addTagTitle={t('Add segment tag')} />

            <Dialog.ButtonRow>
              <DialogButton onClick={onSegmentTagsConfirm} disabled={editingTag != null} primary>
                <SaveIcon style={{ verticalAlign: 'baseline', fontSize: '.8em', marginRight: '.3em' }} />
                {t('Save')}
              </DialogButton>
            </Dialog.ButtonRow>

            <Dialog.CloseButton />
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <motion.div
        className="segment-list"
        onClick={handleListBlankClick}
        style={{ width: '100%', background: 'transparent', color: 'var(--text-muted)', transition: darkModeTransition, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
        initial={{ x: width }}
        animate={{ x: 0 }}
        exit={{ x: width }}
        transition={springAnimation}
      >
        {/* 页签名已移到右栏顶部 RightPanelHeader；这里只保留 invert 警告 / 空态提示 */}
        {segmentsOrInverse.length === 0 && (
          <div
            className="no-user-select"
            style={{ padding: '12px 14px', fontSize: 12, lineHeight: 1.5, color: 'var(--text-muted)', flexShrink: 0 }}
          >
            {getHeader()}
          </div>
        )}

        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd} onDragStart={handleDragStart} modifiers={[restrictToVerticalAxis]}>
          <SortableContext items={sortableList} strategy={verticalListSortingStrategy}>
            <div ref={scrollerRef} style={{ padding: '8px 8px 12px', overflowX: 'hidden', overflowY: 'scroll', flexGrow: 1 }} className="consistent-scrollbar">
              <div style={{ height: rowVirtualizer.getTotalSize(), position: 'relative', overflow: 'hidden' }}>
                {rowVirtualizer.getVirtualItems().map((virtualRow) => {
                  const { id, seg } = sortableList[virtualRow.index]!;
                  const selected = 'selected' in seg ? seg.selected : true;
                  const isActive = !invertCutSegments && currentSegIndex === virtualRow.index;

                  return (
                    <div
                      key={id}
                      data-index={virtualRow.index}
                      ref={rowVirtualizer.measureElement}
                      style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        width: '100%',
                        transform: `translateY(${virtualRow.start}px)`,
                      }}
                    >
                      {renderSegment({ seg, index: virtualRow.index, selected, isActive })}
                    </div>
                  );
                })}
              </div>
            </div>
          </SortableContext>

          <DragOverlay>
            {draggingSeg ? renderSegment({ seg: draggingSeg.seg, index: sortableList.indexOf(draggingSeg), dragging: true }) : null}
          </DragOverlay>
        </DndContext>

        {isOnlyMarkers && (
          <div style={{ padding: '12px 14px', color: 'var(--text-muted)', fontSize: 12, lineHeight: 1.5 }}>
            {t('Markers are segments without an end time and will not be exported. Convert markers to segments by setting their end time.')}
          </div>
        )}

        {draftCut != null && (
          <div className="lb-segment-draft no-user-select">
            <span className="lb-segment-draft-title">{t('Add segment')}</span>
            <span>I {draftCut.start != null ? formatTimecode({ seconds: draftCut.start }) : '—'}</span>
            <span>O {draftCut.end != null ? formatTimecode({ seconds: draftCut.end }) : '—'}</span>
            <button type="button" className="clickable-icon" title={t('Cancel')} aria-label={t('Cancel')} onClick={onClearDraft}>
              <XIcon size={14} />
            </button>
          </div>
        )}

        {renderFooter()}
      </motion.div>
    </>
  );
}

export default memo(SegmentList);
