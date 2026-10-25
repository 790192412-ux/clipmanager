import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { FFprobeStream } from '../../../common/ffprobe';
import type { RemuxFormat } from '../../../common/types';
import { readFileFfprobeMeta } from '../ffmpeg';
import useUserSettings from '../hooks/useUserSettings';
import * as Dialog from '../components/Dialog';
import { DialogButton } from '../components/Button';
import Select from '../components/Select';
import TextInput from '../components/TextInput';
import OutDirSelector from '../components/OutDirSelector';
import { basename, dirname } from '../util/path';

/* eslint-disable react-hooks/set-state-in-effect, no-continue */

const mp4VideoCodecs = new Set(['h264', 'hevc', 'av1', 'mpeg4']);
const mp4AudioCodecs = new Set(['aac', 'mp3', 'ac3', 'eac3', 'alac']);
const mp4SubtitleCodecs = new Set(['mov_text']);

type FileAction = 'fallback' | 'drop' | 'skip';

export interface RemuxPerFilePlan {
  path: string,
  outFormat: RemuxFormat,
  streamIds: number[],
}

export interface RemuxStartPayload {
  format: RemuxFormat,
  fileNameTemplate: string,
  plans: RemuxPerFilePlan[],
}

interface FileMeta {
  streams: FFprobeStream[],
  error?: string,
}

function getIncompatibleStreams(streams: FFprobeStream[], format: RemuxFormat) {
  if (format === 'matroska') return [];

  return streams.filter((stream) => {
    const codec = stream.codec_name ?? '';
    if (stream.codec_type === 'video') return !mp4VideoCodecs.has(codec);
    if (stream.codec_type === 'audio') return !mp4AudioCodecs.has(codec);
    if (stream.codec_type === 'subtitle') return !mp4SubtitleCodecs.has(codec);
    return true;
  });
}

function describeStream(stream: FFprobeStream) {
  const codec = stream.codec_name ?? '?';
  const language = stream.tags?.language;
  const title = stream.tags?.title;
  return `${stream.codec_type ?? '?'} #${stream.index + 1}: ${codec}${language ? ` (${language})` : ''}${title ? ` — ${title}` : ''}`;
}

function RemuxDialog({
  open, files, defaultFormat, defaultFileNameTemplate, onClose, onStart,
}: {
  open: boolean,
  files: string[],
  defaultFormat: RemuxFormat,
  defaultFileNameTemplate: string,
  onClose: () => void,
  onStart: (payload: RemuxStartPayload) => void,
}) {
  const { t } = useTranslation();
  const { customOutDir } = useUserSettings();
  const [format, setFormat] = useState<RemuxFormat>(defaultFormat);
  const [fileNameTemplate, setFileNameTemplate] = useState(defaultFileNameTemplate);
  const [metaByPath, setMetaByPath] = useState<Record<string, FileMeta>>({});
  const [actions, setActions] = useState<Record<string, FileAction>>({});
  const [probing, setProbing] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    setFormat(defaultFormat);
    setFileNameTemplate(defaultFileNameTemplate);
    setActions({});
    return undefined;
  }, [open, defaultFormat, defaultFileNameTemplate]);

  useEffect(() => {
    if (!open || files.length === 0) return undefined;
    let cancelled = false;
    setProbing(true);
    setMetaByPath({});

    (async () => {
      const result: Record<string, FileMeta> = {};
      for (const path of files) {
        try {
          const meta = await readFileFfprobeMeta(path);
          result[path] = { streams: meta.streams as FFprobeStream[] };
        } catch (err) {
          result[path] = { streams: [], error: err instanceof Error ? err.message : String(err) };
        }
      }
      if (!cancelled) {
        setMetaByPath(result);
        setProbing(false);
      }
    })().catch(() => {
      if (!cancelled) setProbing(false);
    });

    return () => { cancelled = true; };
  }, [open, files]);

  const incompatibleByPath = useMemo(() => {
    const result: Record<string, FFprobeStream[]> = {};
    for (const path of files) {
      const meta = metaByPath[path];
      if (meta == null || meta.error != null) continue;
      result[path] = getIncompatibleStreams(meta.streams, format);
    }
    return result;
  }, [files, format, metaByPath]);

  const hasWork = useMemo(() => files.some((path) => {
    const meta = metaByPath[path];
    if (meta == null || meta.error != null) return false;
    const incompatible = incompatibleByPath[path] ?? [];
    const action = actions[path] ?? 'fallback';
    if (format === 'matroska' || incompatible.length === 0) return true;
    return action !== 'skip';
  }), [actions, files, format, incompatibleByPath, metaByPath]);

  const handleStart = useCallback(() => {
    const plans: RemuxPerFilePlan[] = [];

    for (const path of files) {
      const meta = metaByPath[path];
      if (meta == null || meta.error != null || meta.streams.length === 0) continue;

      const allIds = meta.streams.map((stream) => stream.index);
      const incompatible = incompatibleByPath[path] ?? [];

      if (format === 'matroska' || incompatible.length === 0) {
        plans.push({ path, outFormat: format, streamIds: allIds });
        continue;
      }

      const action = actions[path] ?? 'fallback';
      if (action === 'skip') continue;
      if (action === 'fallback') {
        plans.push({ path, outFormat: 'matroska', streamIds: allIds });
        continue;
      }

      const incompatibleIds = new Set(incompatible.map((stream) => stream.index));
      const compatibleIds = allIds.filter((id) => !incompatibleIds.has(id));
      if (compatibleIds.length > 0) plans.push({ path, outFormat: 'mp4', streamIds: compatibleIds });
    }

    onStart({ format, fileNameTemplate, plans });
  }, [actions, fileNameTemplate, files, format, incompatibleByPath, metaByPath, onStart]);

  return (
    <Dialog.Root open={open} onOpenChange={(nextOpen) => { if (!nextOpen) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay />
        <Dialog.Content className="lb-remux-dialog" aria-describedby={undefined}>
          <Dialog.Title>{t('Lossless remux')}</Dialog.Title>
          <Dialog.Description>{t('Copies the original streams without re-encoding.')}</Dialog.Description>

          <div className="lb-remux-form">
            <div className="lb-remux-field">
              <span>{t('Remux format')}</span>
              <Select value={format} onChange={(e) => setFormat(e.target.value as RemuxFormat)}>
                <option value="mp4">MP4</option>
                <option value="matroska">MKV</option>
              </Select>
            </div>

            <div className="lb-remux-field">
              <span>{t('File name template')}</span>
              <TextInput value={fileNameTemplate} onChange={(e) => setFileNameTemplate(e.target.value)} />
            </div>

            <div className="lb-remux-field">
              <span>{t('Working directory')}</span>
              <OutDirSelector>
                <button type="button" className="lb-remux-dir-btn" title={customOutDir ?? t('Same directory as input file')}>
                  {customOutDir ?? t('Same directory as input file')}
                </button>
              </OutDirSelector>
            </div>
          </div>

          <div className="lb-remux-file-list">
            {probing && <div className="lb-remux-note">{t('Scanning files')}…</div>}

            {!probing && files.map((path) => {
              const meta = metaByPath[path];
              const incompatible = incompatibleByPath[path] ?? [];
              const action = actions[path] ?? 'fallback';
              const incompatibleDescription = incompatible.map((stream) => describeStream(stream)).join('; ');
              const problem = meta?.error != null;

              return (
                <div className={`lb-remux-file${problem ? ' has-error' : ''}`} key={path}>
                  <div className="lb-remux-file-head">
                    <div className="lb-remux-file-name" title={path}>{basename(path)}</div>
                    {problem ? (
                      <span className="lb-remux-badge is-error">{t('Failed to read file')}</span>
                    ) : (format === 'mp4' && incompatible.length > 0 ? (
                      <span className="lb-remux-badge is-warning">{t('Incompatible tracks')}: {incompatible.length}</span>
                    ) : (
                      <span className="lb-remux-badge is-ok">{t('Compatible')}</span>
                    ))}
                  </div>

                  {format === 'mp4' && incompatible.length > 0 && (
                    <>
                      <div className="lb-remux-problem">{incompatibleDescription}</div>
                      <Select
                        value={action}
                        onChange={(e) => setActions((prev) => ({ ...prev, [path]: e.target.value as FileAction }))}
                      >
                        <option value="fallback">{t('Fallback to MKV')}</option>
                        <option value="drop">{t('Drop incompatible tracks')}</option>
                        <option value="skip">{t('Skip this file')}</option>
                      </Select>
                    </>
                  )}

                  {format === 'mp4' && incompatible.length === 0 && !problem && (
                    <div className="lb-remux-problem is-ok">
                      {meta?.streams.map((stream) => describeStream(stream)).join(' · ')}
                    </div>
                  )}

                  {format === 'matroska' && !problem && (
                    <div className="lb-remux-problem is-ok">
                      {meta?.streams.map((stream) => describeStream(stream)).join(' · ')}
                    </div>
                  )}

                  {problem && <div className="lb-remux-problem">{meta?.error}</div>}
                </div>
              );
            })}

            {!probing && files.length === 0 && <div className="lb-remux-note">{t('No files selected')}</div>}
          </div>

          <div className="lb-remux-footer">
            <div className="lb-remux-note">
              {t('Output folder:')} {customOutDir ?? (files[0] != null ? dirname(files[0]) : t('Same directory as input file'))}
            </div>
            <Dialog.ButtonRow>
              <Dialog.Close asChild>
                <DialogButton>{t('Cancel')}</DialogButton>
              </Dialog.Close>
              <DialogButton primary disabled={probing || !hasWork} onClick={handleStart}>{t('Start')}</DialogButton>
            </Dialog.ButtonRow>
          </div>

          <Dialog.CloseButton />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export default memo(RemuxDialog);
