import type { DragEventHandler, MouseEvent as ReactMouseEvent, ReactNode } from 'react';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { motion } from 'motion/react';
import type { DragEndEvent, DragStartEvent } from '@dnd-kit/core';
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors, DragOverlay, useDraggable, useDroppable } from '@dnd-kit/core';
import {
  ArrowUpNarrowWideIcon, ArrowUpRightIcon, ChevronDownIcon, ChevronsDownUpIcon, ChevronsUpDownIcon, CircleHelpIcon,
  ClipboardIcon, CombineIcon, Edit3Icon, FileVideoIcon, FilesIcon, FolderPlusIcon, GalleryVerticalIcon, RefreshCwIcon, SearchIcon,
  SettingsIcon, Trash2Icon, XIcon,
} from '../custom/lucide-icons';

import BatchFile from './BatchFile';
import LbMenu from '../custom/LbMenu';
import type { LbMenuGroup } from '../custom/LbMenu';
import VaultManager from '../custom/VaultManager';
import InlineRename from '../custom/InlineRename';
import { getActivePane, setActivePane } from '../custom/activePane';
import { OpenVaultIcon } from '../custom/ObsidianIcons';
import { darkModeTransition } from '../colors';
import type { BatchFile as BatchFileType } from '../types';
import useUserSettings from '../hooks/useUserSettings';
import { basename, dirname } from '../util/path';
import {
  copyEntryPath, createUniqueFolder, isSameOrInsidePath, moveEntry, remapEntryPath, renameEntry, showEntryInFolder,
  validateEntryName,
} from '../custom/vaultFs';
import { isImagePath } from '../custom/vault';
import type { VaultMutation } from '../custom/vaultFs';

// P1.11：左栏结构与尺寸全部照 LocalBase（类名一一对应，样式来自 custom/lb.css）：
//   .sidebar
//     ├─ .side-head      （视图切换 文件/搜索 → 横细线 → .side-toolbar 5 个功能键）
//     ├─ .side-body      （.tree-row 文件树，padding 4 12 24）
//     └─ .side-foot      （42 高：⌃ 文件夹 + ⓘ + ⚙，点开 .menu 弹层）
// P1.16：真正嵌套的目录树（类名/结构全部对齐 Obsidian）
//   .tree-item.nav-folder > .tree-item-self.nav-folder-title + .tree-item-children（导轨线在 children 上）
interface DirNode { name: string, path: string, dirs: Map<string, DirNode>, files: BatchFileType[] }

// 计算所有路径的公共目录前缀（用来把「相对子目录」算出来做分组）
function getCommonDir(paths: string[]) {
  if (paths.length === 0) return '';
  const dirs = paths.map((p) => dirname(p).split(/[\\/]/u));
  const first = dirs[0]!;
  const common: string[] = [];
  for (const [i, seg] of first.entries()) {
    if (dirs.every((d) => d[i] === seg)) common.push(seg);
    else break;
  }
  return common.join('\\');
}

const expandedStorageKey = (dir: string) => `lc-tree-expanded:${dir}`;
function readExpanded(dir: string): string[] {
  try {
    const raw = localStorage.getItem(expandedStorageKey(dir));
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

interface TreeMenuState {
  x: number,
  y: number,
  kind: 'file' | 'folder' | 'root',
  path: string,
  isDirectory: boolean,
}

interface EditingState { path: string, name: string, isDirectory: boolean }

function VaultFolderRow({ node, fileCount, isExpanded, isEditing, isFocused, onToggle, onContextMenu, onSubmitRename, onCancelRename }: {
  node: DirNode,
  fileCount: number,
  isExpanded: boolean,
  isEditing: boolean,
  isFocused: boolean,
  onToggle: () => void,
  onContextMenu: (event: ReactMouseEvent<HTMLDivElement>) => void,
  onSubmitRename: (value: string) => Promise<boolean> | boolean,
  onCancelRename: () => void,
}) {
  const draggable = useDraggable({ id: `folder:${node.path}`, data: { type: 'folder', path: node.path, name: node.name } });
  const droppable = useDroppable({ id: `folder-target:${node.path}`, data: { type: 'folder-target', path: node.path } });

  const setRef = useCallback((element: HTMLDivElement | null) => {
    draggable.setNodeRef(element);
    droppable.setNodeRef(element);
  }, [draggable, droppable]);

  const isCollapsed = !isExpanded;
  const className = [
    'tree-item-self nav-folder-title mod-collapsible is-clickable',
    isCollapsed ? 'is-collapsed' : '',
    isEditing ? 'is-being-renamed' : '',
    isFocused ? 'is-focused' : '',
    droppable.isOver ? 'is-drop-target' : '',
  ].join(' ');

  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions
    <div
      // eslint-disable-next-line react/jsx-props-no-spreading
      {...(!isEditing ? draggable.attributes : {})}
      // eslint-disable-next-line react/jsx-props-no-spreading
      {...(!isEditing ? draggable.listeners : {})}
      ref={setRef}
      className={className}
      style={{ opacity: draggable.isDragging ? 0.4 : undefined }}
      onClick={() => { if (!isEditing) onToggle(); }}
      onContextMenu={onContextMenu}
      title={node.path}
    >
      <span className={`collapse-icon${isCollapsed ? ' is-collapsed' : ''}`}>
        <ChevronDownIcon size={10} />
      </span>
      {isEditing ? (
        <InlineRename initialValue={node.name} onSubmit={onSubmitRename} onCancel={onCancelRename} />
      ) : (
        <>
          <span className="tree-item-inner nav-folder-title-content">{node.name}</span>
          <span className="tree-item-flair">{fileCount}</span>
        </>
      )}
    </div>
  );
}

function BatchFilesList({ selectedBatchFiles, filePath, width, batchFiles, setBatchFiles, vaultFolders, vaultTruncated, onSelectedBatchFilesChange, onBatchFileOpen, onMergeFilesClick, onConvertFiles, onConvertFolder, onRemuxFiles, onRemuxFolder, onDrop, folderName, activeDir, recentDirs, onOpenFolder, onSwitchVault, startManagerOpen, onReorderDirs, onAddOnlyDir, onRemoveDir, onSettings, onVaultMutation, onRefreshVault, onTrashEntries }: {
  selectedBatchFiles: string[],
  filePath: string | undefined,
  width: number,
  batchFiles: BatchFileType[],
  setBatchFiles: (f: BatchFileType[]) => void,
  /** 当前仓库下所有文件夹（含空文件夹），由 listVaultEntries 递归收集 */
  vaultFolders: string[],
  /** 仓库太大时只返回了部分媒体文件 */
  vaultTruncated: boolean,
  onSelectedBatchFilesChange: (paths: string[]) => void,
  onBatchFileOpen: (path: string, newTab: boolean) => void,
  onTrashEntries: (paths: string[]) => void,
  onMergeFilesClick: () => void,
  onConvertFiles: (paths: string[]) => void,
  onConvertFolder: (path: string) => void,
  onRemuxFiles: (paths: string[]) => void,
  onRemuxFolder: (path: string) => void,
  onDrop: DragEventHandler<HTMLDivElement>,
  folderName?: string | undefined,
  recentDirs: string[],
  onOpenFolder: () => void,
  onSwitchVault: (dir: string) => void,
  /** 当前展示的目录（切仓库时改的是这个，不是当前打开的文件） */
  activeDir?: string | undefined,
  /** 启动时直接弹「管理仓库」（只在没有任何上次会话的情况下 true） */
  startManagerOpen: boolean,
  /** 管理面板里拖动排序后回写 recentDirs */
  onReorderDirs: (dirs: string[]) => void,
  onAddOnlyDir: () => void,
  onRemoveDir: (dir: string) => void,
  onSettings: () => void,
  onVaultMutation: (mutation: VaultMutation) => Promise<void>,
  onRefreshVault: () => Promise<void>,
}) {
  const { t } = useTranslation();
  const { springAnimation } = useUserSettings();

  const [sortDesc, setSortDesc] = useState<boolean>();
  const [expandedByVault, setExpandedByVault] = useState<Record<string, string[]>>({});
  const [filter, setFilter] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [menuAt, setMenuAt] = useState<{ x: number, y: number } | null>(null);
  const [managerOpen, setManagerOpen] = useState(startManagerOpen);
  const bodyRef = useRef<HTMLDivElement>(null);
  const currentDirPath = activeDir;
  // 每个仓库单独记展开状态；没有记录时全部折叠（与 Obsidian 新仓库默认一致）
  const expanded = useMemo(
    () => (activeDir ? (expandedByVault[activeDir] ?? readExpanded(activeDir)) : []),
    [activeDir, expandedByVault],
  );

  const persistExpanded = useCallback((next: string[]) => {
    if (!activeDir) return;
    try {
      localStorage.setItem(expandedStorageKey(activeDir), JSON.stringify(next));
    } catch {
      // 忽略存储失败
    }
  }, [activeDir]);

  const updateExpanded = useCallback((next: string[]) => {
    if (!activeDir) return;
    setExpandedByVault((prev) => ({ ...prev, [activeDir]: next }));
    persistExpanded(next);
  }, [activeDir, persistExpanded]);

  const [treeMenu, setTreeMenu] = useState<TreeMenuState>();
  const [editing, setEditing] = useState<EditingState>();
  const [focusedFolderPath, setFocusedFolderPath] = useState<string>();
  const [selectionAnchor, setSelectionAnchor] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const noticeTimerRef = useRef<number>();

  const showNotice = useCallback((message: string) => {
    setNotice(message);
    window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setNotice(undefined), 3000);
  }, []);

  useEffect(() => () => window.clearTimeout(noticeTimerRef.current), []);

  const describeError = useCallback((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    if (message === 'exists') return t('Name already exists');
    return message;
  }, [t]);

  const startRename = useCallback((path: string, isDirectory: boolean) => {
    setTreeMenu(undefined);
    setEditing({ path, name: basename(path) ?? path, isDirectory });
  }, []);

  const cancelRename = useCallback(() => setEditing(undefined), []);

  const commitRename = useCallback(async (value: string) => {
    const current = editing;
    if (!current) return true;
    const name = value.trim();
    const validation = validateEntryName(name);
    if (validation != null) {
      showNotice(t(validation === 'empty' ? 'Name cannot be empty' : 'Invalid name'));
      return false;
    }
    if (name === current.name) {
      setEditing(undefined);
      return true;
    }
    try {
      const newPath = await renameEntry(current.path, name);
      await onVaultMutation({ kind: 'rename', oldPath: current.path, newPath, isDirectory: current.isDirectory });
      if (current.isDirectory) {
        updateExpanded(expanded.map((p) => remapEntryPath(p, current.path, newPath, true) ?? p));
        setFocusedFolderPath(newPath);
      }
      setEditing(undefined);
      return true;
    } catch (error) {
      showNotice(describeError(error));
      return false;
    }
  }, [describeError, editing, expanded, onVaultMutation, showNotice, t, updateExpanded]);

  const createNewFolder = useCallback(async (parentDir?: string) => {
    setTreeMenu(undefined);
    const dir = (parentDir ?? activeDir)?.replaceAll('/', '\\').replace(/\\+$/u, '');
    if (!dir) {
      showNotice(t('Open folder first'));
      return;
    }
    try {
      const newPath = await createUniqueFolder(dir, t('New folder'));
      await onVaultMutation({ kind: 'create-folder', path: newPath });
      updateExpanded([...new Set([...expanded, dir, newPath])]);
      setEditing({ path: newPath, name: basename(newPath) ?? t('New folder'), isDirectory: true });
    } catch (error) {
      showNotice(describeError(error));
    }
  }, [activeDir, describeError, expanded, onVaultMutation, showNotice, t, updateExpanded]);

  const moveInto = useCallback(async (sourcePath: string, targetDir: string, isDirectory: boolean) => {
    const normalizedTarget = targetDir.replaceAll('/', '\\').replace(/\\+$/u, '');
    if (isSameOrInsidePath(sourcePath, normalizedTarget)) {
      showNotice(t('Cannot move a folder into itself'));
      return;
    }
    if (dirname(sourcePath).replaceAll('/', '\\').replace(/\\+$/u, '').toLowerCase() === normalizedTarget.toLowerCase()) return;
    try {
      const newPath = await moveEntry(sourcePath, normalizedTarget);
      if (newPath == null) return;
      await onVaultMutation({ kind: 'move', oldPath: sourcePath, newPath, isDirectory });
      const remapped = expanded.map((p) => remapEntryPath(p, sourcePath, newPath, isDirectory) ?? p);
      updateExpanded([...new Set([...remapped, normalizedTarget])]);
      setFocusedFolderPath((prev) => (prev == null ? prev : remapEntryPath(prev, sourcePath, newPath, isDirectory)));
    } catch (error) {
      showNotice(describeError(error));
    }
  }, [describeError, expanded, onVaultMutation, showNotice, t, updateExpanded]);

  const openTreeMenu = useCallback((event: ReactMouseEvent<HTMLDivElement>, kind: TreeMenuState['kind'], path: string, isDirectory: boolean) => {
    event.preventDefault();
    event.stopPropagation();
    setActivePane('files');
    if (kind === 'file' && !selectedBatchFiles.includes(path)) onSelectedBatchFilesChange([path]);
    setTreeMenu({ x: event.clientX, y: event.clientY, kind, path, isDirectory });
  }, [onSelectedBatchFilesChange, selectedBatchFiles]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'F2' || editing) return;
      if (getActivePane() === 'segments') return;
      if (document.querySelector('.lb-settings, .lb-file-picker, .modal-container')) return;
      const element = document.activeElement;
      if (element instanceof HTMLElement && (element.tagName === 'INPUT' || element.tagName === 'TEXTAREA' || element.isContentEditable)) return;
      if (focusedFolderPath != null) {
        event.preventDefault();
        startRename(focusedFolderPath, true);
        return;
      }
      const target = selectedBatchFiles[0] ?? filePath;
      if (!target || target === activeDir) return;
      event.preventDefault();
      startRename(target, false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeDir, editing, filePath, focusedFolderPath, selectedBatchFiles, startRename]);

  // 顶栏的搜索图标通过 CustomEvent 叫开/关过滤框（与 LocalBase 的 lb:search-focus 同一套做法）
  useEffect(() => {
    const onToggle = () => {
      setFilterOpen((v) => !v);
      setFilter('');
    };
    window.addEventListener('lc:side-search-toggle', onToggle);
    return () => window.removeEventListener('lc:side-search-toggle', onToggle);
  }, []);

  const onSortClick = useCallback(() => {
    const newSortDesc = sortDesc == null ? false : !sortDesc;
    const sortedFiles = [...batchFiles];
    const order = newSortDesc ? -1 : 1;
    // natural language sort (numeric) https://github.com/mifi/lossless-cut/issues/844
    sortedFiles.sort((a, b) => order * a.name.localeCompare(b.name, 'en-US', { numeric: true }));
    setBatchFiles(sortedFiles);
    setSortDesc(newSortDesc);
  }, [batchFiles, setBatchFiles, sortDesc]);

  // 排序图标：升序用 arrow-up-narrow-wide，降序旋转 180°（Obsidian 同套 Lucide）

  // P1.16：真正嵌套的目录树（不再是按目录分组铺平）——
  // 只有这样 .tree-item-children 的 margin/padding/导轨线才能一级一级叠出来
  const tree = useMemo(() => {
    const commonRoot = getCommonDir(batchFiles.map((b) => b.path));
    // 会话/最近目录可能存成 D:/x/y，磁盘路径是 D:\x\y —— 统一成反斜杠再比前缀
    const root = (activeDir ?? commonRoot).replaceAll('/', '\\').replace(/\\+$/u, '');
    const rootLower = root.toLowerCase();
    const kw = filter.trim().toLowerCase();
    const rootNode: DirNode = { name: '', path: root, dirs: new Map(), files: [] };

    const ensureDir = (parts: string[]) => {
      let cur = rootNode;
      for (const nm of parts) {
        let child = cur.dirs.get(nm);
        if (!child) {
          child = { name: nm, path: cur.path ? `${cur.path}\\${nm}` : nm, dirs: new Map(), files: [] };
          cur.dirs.set(nm, child);
        }
        cur = child;
      }
      return cur;
    };

    const relativeParts = (p: string): string[] | undefined => {
      const normalized = p.replaceAll('/', '\\');
      if (!root) return normalized.split(/[\\/]/u).filter(Boolean);
      const lower = normalized.toLowerCase();
      if (lower === rootLower) return [];
      if (!lower.startsWith(`${rootLower}\\`)) return undefined;
      return normalized.slice(root.length).replace(/^[\\/]+/u, '').split(/[\\/]/u).filter(Boolean);
    };

    // 先把所有文件夹（含空文件夹）入树；过滤时只保留有匹配文件的目录
    if (!kw) {
      for (const folder of vaultFolders) {
        const parts = relativeParts(folder);
        if (parts && parts.length > 0) ensureDir(parts);
      }
    }

    for (const f of batchFiles) {
      if (!kw || f.name.toLowerCase().includes(kw)) {
        const parts = relativeParts(f.path);
        if (parts && parts.length > 0) ensureDir(parts.slice(0, -1)).files.push(f);
      }
    }

    // 目录名排序（父在前由递归天然保证）
    const sortNode = (n: DirNode) => {
      n.files.sort((a, b) => a.name.localeCompare(b.name, 'en-US', { numeric: true }));
      n.dirs = new Map([...n.dirs.entries()].sort(([a], [b]) => a.localeCompare(b, 'en-US', { numeric: true })));
      for (const c of n.dirs.values()) sortNode(c);
    };
    sortNode(rootNode);
    return rootNode;
  }, [activeDir, batchFiles, filter, vaultFolders]);

  const allDirPaths = useMemo(() => {
    const out: string[] = [];
    const walk = (n: DirNode) => {
      for (const c of n.dirs.values()) {
        out.push(c.path);
        walk(c);
      }
    };
    walk(tree);
    return out;
  }, [tree]);

  const countFiles = (n: DirNode): number => n.files.length + [...n.dirs.values()].reduce((acc, c) => acc + countFiles(c), 0);

  const isEmpty = tree.files.length === 0 && tree.dirs.size === 0;

  // 与树渲染顺序一致（先子目录、后本层文件），供 Shift 连选用
  const flatFilePaths = useMemo(() => {
    const out: string[] = [];
    const walk = (node: DirNode) => {
      for (const child of node.dirs.values()) walk(child);
      for (const file of node.files) out.push(file.path);
    };
    walk(tree);
    return out;
  }, [tree]);

  const handleFileSelect = useCallback((path: string, event: ReactMouseEvent<HTMLDivElement>) => {
    setActivePane('files');
    setFocusedFolderPath(undefined);
    const additive = event.ctrlKey || event.metaKey;

    if (event.shiftKey && selectionAnchor != null) {
      const startIndex = flatFilePaths.indexOf(selectionAnchor);
      const endIndex = flatFilePaths.indexOf(path);
      if (startIndex !== -1 && endIndex !== -1) {
        const [start, end] = startIndex <= endIndex ? [startIndex, endIndex] : [endIndex, startIndex];
        const range = flatFilePaths.slice(start, end + 1);
        const base = additive ? selectedBatchFiles.filter((p) => !range.includes(p)) : [];
        onSelectedBatchFilesChange([...base, ...range]);
        return;
      }
    }

    if (additive) {
      const next = selectedBatchFiles.includes(path)
        ? selectedBatchFiles.filter((p) => p !== path)
        : [...selectedBatchFiles, path];
      onSelectedBatchFilesChange(next);
      setSelectionAnchor(path);
      return;
    }

    onSelectedBatchFilesChange([path]);
    setSelectionAnchor(path);
  }, [flatFilePaths, onSelectedBatchFilesChange, selectedBatchFiles, selectionAnchor]);

  // 点树空白处清空选择（用原生监听，避免把容器做成可交互元素）
  useEffect(() => {
    const element = bodyRef.current;
    if (!element) return undefined;
    const onClick = (event: MouseEvent) => {
      if (event.target !== element) return;
      setActivePane('files');
      onSelectedBatchFilesChange([]);
      setSelectionAnchor(undefined);
      setFocusedFolderPath(undefined);
    };
    element.addEventListener('click', onClick);
    return () => element.removeEventListener('click', onClick);
  }, [onSelectedBatchFilesChange]);

  const allCollapsed = allDirPaths.length > 0 && allDirPaths.every((d) => !expanded.includes(d));

  const [draggingItem, setDraggingItem] = useState<{ type: 'file' | 'folder', path: string, name: string }>();

  const { setNodeRef: setRootDropRef, isOver: isRootOver } = useDroppable({
    id: 'folder-target:root',
    data: { type: 'folder-target', path: activeDir ?? '' },
  });

  const setFilesContainerRef = useCallback((element: HTMLDivElement | null) => {
    bodyRef.current = element;
    setRootDropRef(element);
  }, [setRootDropRef]);

  const sensors = useSensors(useSensor(PointerSensor, {
    activationConstraint: {
      distance: 10,
    },
  }));

  const handleDragStart = (event: DragStartEvent) => {
    const data = event.active.data.current as { type?: string, path?: string } | undefined;
    if ((data?.type === 'file' || data?.type === 'folder') && data.path != null) {
      setDraggingItem({ type: data.type, path: data.path, name: basename(data.path) ?? data.path });
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setDraggingItem(undefined);
    const { active, over } = event;
    if (over == null) return;

    const activeData = active.data.current as { type?: string, path?: string } | undefined;
    const overData = over.data.current as { type?: string, path?: string } | undefined;

    if ((activeData?.type === 'file' || activeData?.type === 'folder') && activeData.path != null && overData?.type === 'folder-target' && overData.path) {
      const targetDir = overData.path;
      const isDirectory = activeData.type === 'folder';
      const pathsToMove = !isDirectory && selectedBatchFiles.includes(activeData.path)
        ? selectedBatchFiles
        : [activeData.path];
      (async () => {
        for (const path of pathsToMove) await moveInto(path, targetDir, isDirectory);
      })().catch(() => undefined);
    }
  };


  const selectedMediaPaths = useMemo(() => selectedBatchFiles.filter((path) => !isImagePath(path)), [selectedBatchFiles]);

  const toggleDir = useCallback((dir: string) => {
    const next = expanded.includes(dir) ? expanded.filter((d) => d !== dir) : [...expanded, dir];
    updateExpanded(next);
  }, [expanded, updateExpanded]);

  const onToggleAllDirs = useCallback(() => {
    const next = allCollapsed ? allDirPaths : [];
    updateExpanded(next);
  }, [allCollapsed, allDirPaths, updateExpanded]);

  // 定位当前文件（Obsidian .nav-file-title.is-active → scrollIntoView）
  const onRevealActive = useCallback(() => {
    const el = bodyRef.current?.querySelector('.tree-item-self.is-active');
    if (el instanceof HTMLElement) el.scrollIntoView({ block: 'nearest' });
  }, []);

  // P1.22：菜单只留「仓库列表 + 管理仓库…」。转格式已搬到 ribbon；
  // 点仓库名 = 切换当前展示的目录（不是「把这些文件选中来合并」）
  const menuGroups = useMemo(() => {
    const dirList = currentDirPath && !recentDirs.includes(currentDirPath)
      ? [currentDirPath, ...recentDirs]
      : recentDirs;

    return [
      {
        items: dirList.map((dir) => ({
          label: basename(dir) ?? dir,
          hint: dir,
          checked: dir === currentDirPath,
          hideIconSlot: true,
          onSelect: () => { setFocusedFolderPath(undefined); onSwitchVault(dir); },
        })),
      },
      {
        items: [
          { label: `${t('Manage vaults')}…`, icon: <OpenVaultIcon size={16} />, onSelect: () => setManagerOpen(true) },
        ],
      },
    ];
  }, [t, currentDirPath, recentDirs, onSwitchVault]);

  const treeMenuGroups = useMemo<LbMenuGroup[]>(() => {
    if (!treeMenu) return [];
    const { kind, path } = treeMenu;

    if (kind === 'file') {
      const targetPaths = selectedBatchFiles.includes(path) ? selectedBatchFiles : [path];
      const mediaTargetPaths = targetPaths.filter((targetPath) => !isImagePath(targetPath));
      const isImage = isImagePath(path);
      const trashLabel = targetPaths.length > 1 ? `${t('Move to Recycle Bin')} (${targetPaths.length})` : t('Move to Recycle Bin');
      return [{
        items: [
          { label: t('Open'), icon: <FileVideoIcon size={16} />, onSelect: () => onBatchFileOpen(path, false) },
          { label: t('Rename'), icon: <Edit3Icon size={16} />, onSelect: () => startRename(path, false) },
          { label: t('Copy path'), icon: <ClipboardIcon size={16} />, onSelect: () => { copyEntryPath(path).then(() => showNotice(t('Path copied'))).catch(() => undefined); } },
          { label: t('Show in system explorer'), icon: <ArrowUpRightIcon size={16} />, onSelect: () => showEntryInFolder(path) },
        ],
      }, ...(!isImage && mediaTargetPaths.length > 0 ? [{
        title: t('Convert / remux'),
        items: [
          { label: `${t('Lossless remux')}…`, icon: <FilesIcon size={16} />, onSelect: () => onRemuxFiles(mediaTargetPaths) },
          { label: `${t('Preview convert (player compatibility)')}…`, icon: <RefreshCwIcon size={16} />, onSelect: () => onConvertFiles(mediaTargetPaths) },
          ...(mediaTargetPaths.length >= 2 ? [{
            label: `${t('Merge/concatenate files')}…`,
            icon: <CombineIcon size={16} />,
            onSelect: onMergeFilesClick,
          }] : []),
        ],
      }] : []), {
        items: [
          { label: trashLabel, icon: <Trash2Icon size={16} />, tone: 'warning', onSelect: () => onTrashEntries(targetPaths) },
        ],
      }];
    }

    if (kind === 'folder') {
      return [{
        items: [
          { label: t('New folder'), icon: <FolderPlusIcon size={16} />, onSelect: () => { createNewFolder(path).catch(() => undefined); } },
          { label: t('Rename'), icon: <Edit3Icon size={16} />, onSelect: () => startRename(path, true) },
          { label: t('Copy path'), icon: <ClipboardIcon size={16} />, onSelect: () => { copyEntryPath(path).then(() => showNotice(t('Path copied'))).catch(() => undefined); } },
          { label: t('Show in system explorer'), icon: <ArrowUpRightIcon size={16} />, onSelect: () => showEntryInFolder(path) },
        ],
      }, {
        title: t('Convert / remux'),
        items: [
          { label: `${t('Lossless remux')}…`, icon: <FilesIcon size={16} />, onSelect: () => onRemuxFolder(path) },
          { label: `${t('Preview convert (player compatibility)')}…`, icon: <RefreshCwIcon size={16} />, onSelect: () => onConvertFolder(path) },
        ],
      }, {
        items: [
          { label: t('Refresh'), icon: <RefreshCwIcon size={16} />, onSelect: () => { onRefreshVault().catch(() => undefined); } },
          { label: t('Move to Recycle Bin'), icon: <Trash2Icon size={16} />, tone: 'warning', onSelect: () => onTrashEntries([path]) },
        ],
      }];
    }

    return [{
      items: [
        { label: t('New folder'), icon: <FolderPlusIcon size={16} />, onSelect: () => { createNewFolder(path).catch(() => undefined); } },
        { label: t('Refresh'), icon: <RefreshCwIcon size={16} />, onSelect: () => { onRefreshVault().catch(() => undefined); } },
        { label: t('Open folder'), icon: <FolderPlusIcon size={16} />, onSelect: () => { setFocusedFolderPath(undefined); onOpenFolder(); } },
      ],
    }, {
      items: [
        { label: allCollapsed ? t('Expand all') : t('Collapse all'), icon: allCollapsed ? <ChevronsUpDownIcon size={16} /> : <ChevronsDownUpIcon size={16} />, onSelect: onToggleAllDirs },
      ],
    }];
  }, [allCollapsed, createNewFolder, onBatchFileOpen, onConvertFiles, onConvertFolder, onMergeFilesClick, onOpenFolder, onRefreshVault, onRemuxFiles, onRemuxFolder, onToggleAllDirs, onTrashEntries, selectedBatchFiles, showNotice, startRename, t, treeMenu]);

  const dragPreview = useMemo(() => {
    if (draggingItem == null) return null;
    if (draggingItem.type === 'folder') {
      return (
        <div className="tree-item-self nav-folder-title lb-drag-folder">
          <span className="tree-item-inner nav-folder-title-content">{draggingItem.name}</span>
        </div>
      );
    }
    return <BatchFile dragging path={draggingItem.path} name={draggingItem.name} />;
  }, [draggingItem]);

  // 递归渲染：缩进与导轨线全由 .tree-item-children 叠出来，行本身不再算 padding
  const renderNode = (node: DirNode): ReactNode => (
    <>
      {[...node.dirs.values()].map((child) => {
        const isExpanded = expanded.includes(child.path);
        const isCollapsed = !isExpanded;
        return (
          <div className="tree-item nav-folder" key={child.path}>
            <VaultFolderRow
              node={child}
              fileCount={countFiles(child)}
              isExpanded={isExpanded}
              isEditing={editing?.path === child.path}
              isFocused={focusedFolderPath === child.path}
              onToggle={() => { setActivePane('files'); setFocusedFolderPath(child.path); toggleDir(child.path); }}
              onContextMenu={(event) => openTreeMenu(event, 'folder', child.path, true)}
              onSubmitRename={commitRename}
              onCancelRename={cancelRename}
            />
            {!isCollapsed && <div className="tree-item-children">{renderNode(child)}</div>}
          </div>
        );
      })}

      {node.files.map(({ path, name }) => (
        <BatchFile
          key={path}
          path={path}
          name={name}
          isSelected={selectedBatchFiles.includes(path)}
          isOpen={filePath === path}
          onSelect={handleFileSelect}
          onOpen={onBatchFileOpen}
          onContextMenu={(event, targetPath) => openTreeMenu(event, 'file', targetPath, false)}
          isEditing={editing?.path === path}
          onSubmitRename={commitRename}
          onCancelRename={cancelRename}
        />
      ))}
    </>
  );

  return (
    <motion.div
      className="sidebar no-user-select"
      style={{ width, transition: darkModeTransition }}
      initial={{ x: -width }}
      animate={{ x: 0 }}
      exit={{ x: -width }}
      transition={springAnimation}
      onDrop={onDrop}
    >
      {/* 顶部：Obsidian 原文 .nav-header（padding 8）+ .nav-buttons-container（横排 · 居中 · gap 2）
          5 键：合并 / 新建文件夹 / 排序 / 定位 / 展开 */}
      <div className="nav-header">
        <div className="nav-buttons-container">
          <button
            type="button"
            className="clickable-icon"
            title={`${t('Preview convert (player compatibility)')}…`}
            disabled={selectedMediaPaths.length === 0}
            onClick={() => onConvertFiles(selectedMediaPaths)}
          >
            <RefreshCwIcon size={16} />
          </button>

          <button type="button" className="clickable-icon" title={t('New folder')} disabled={!activeDir} onClick={() => { createNewFolder(activeDir).catch(() => undefined); }}>
            <FolderPlusIcon size={16} />
          </button>

          <button type="button" className="clickable-icon" title={t('Sort items')} onClick={onSortClick}>
            <ArrowUpNarrowWideIcon size={16} style={sortDesc ? { transform: 'rotate(180deg)' } : undefined} />
          </button>

          <button type="button" className="clickable-icon" title={t('Reveal current file')} onClick={onRevealActive}>
            <GalleryVerticalIcon size={16} />
          </button>

          <button type="button" className="clickable-icon" title={allCollapsed ? t('Expand all') : t('Collapse all')} onClick={onToggleAllDirs}>
            {allCollapsed ? <ChevronsUpDownIcon size={16} /> : <ChevronsDownUpIcon size={16} />}
          </button>
        </div>

        {filterOpen && (
          <div className="side-filter-row">
            <SearchIcon size={14} />
            <input
              // eslint-disable-next-line jsx-a11y/no-autofocus
              autoFocus
              value={filter}
              placeholder={t('Filter')}
              onChange={(e) => setFilter(e.target.value)}
            />
            <XIcon size={14} role="button" tabIndex={-1} onClick={() => { setFilter(''); setFilterOpen(false); }} />
          </div>
        )}
      </div>

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd} onDragStart={handleDragStart}>
        <div
          className={`nav-files-container${isRootOver ? ' is-drop-target' : ''}`}
          ref={setFilesContainerRef}
          onContextMenu={(event) => {
            if (event.defaultPrevented) return;
            openTreeMenu(event, 'root', activeDir ?? '', true);
          }}
        >
          {!isEmpty && renderNode(tree)}
          {vaultTruncated && <div className="tree-truncated">{t('Folder is too large; showing a partial list')}</div>}
        </div>

        <DragOverlay>
          {dragPreview}
        </DragOverlay>
      </DndContext>

      {notice && <div className="lb-tree-notice">{notice}</div>}

      {/* 底栏：Obsidian 原文 .workspace-sidedock-vault-profile（app.css:6319）
          padding 8 · gap 4 · border-top 1px；中间切换器 padding 4 8 / gap 8 / 名字 13px 500 */}
      <div className="workspace-sidedock-vault-profile">
        <div
          className="workspace-drawer-vault-switcher"
          title={folderName ?? t('Open folder')}
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            setMenuAt({ x: r.left, y: r.top });
          }}
        >
          <span className="workspace-drawer-vault-switcher-icon">
            <ChevronsUpDownIcon size={16} />
          </span>
          <span className="workspace-drawer-vault-name">{folderName ?? t('No folder selected')}</span>
        </div>

        <div className="workspace-drawer-vault-actions">
          <button type="button" className="clickable-icon is-placeholder" title={t('Help')}>
            <CircleHelpIcon size={16} />
          </button>
          <button type="button" className="clickable-icon" title={t('Settings')} onClick={onSettings}>
            <SettingsIcon size={16} />
          </button>
        </div>
      </div>

      {menuAt && <LbMenu x={menuAt.x} y={menuAt.y} groups={menuGroups} onClose={() => setMenuAt(null)} />}
      {treeMenu && <LbMenu x={treeMenu.x} y={treeMenu.y} groups={treeMenuGroups} onClose={() => setTreeMenu(undefined)} />}

      {managerOpen && (
        <VaultManager
          currentDir={currentDirPath}
          dirs={recentDirs}
          onOpenExisting={(dir) => { setManagerOpen(false); onSwitchVault(dir); }}
          onPickFolder={() => { setManagerOpen(false); onOpenFolder(); }}
          onAddOnly={() => { setManagerOpen(false); onAddOnlyDir(); }}
          onReorder={onReorderDirs}
          onRemove={onRemoveDir}
          onClose={() => setManagerOpen(false)}
        />
      )}
    </motion.div>
  );
}

export default memo(BatchFilesList);
