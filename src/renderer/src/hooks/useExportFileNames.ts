import { useCallback } from 'react';
import invariant from 'tiny-invariant';

import type { FileFfprobeMeta } from '../ffmpeg';
import type { FileStats, FormatTimecode, SegmentToExport } from '../types';
import type { GenerateMergedOutFileNamesParams } from '../util/outputNameTemplate';
import { generateCutFileNames as generateCutFileNamesRaw, generateCutMergedFileNames as generateCutMergedFileNamesRaw, generateMergedFileNames as generateMergedFileNamesRaw } from '../util/outputNameTemplate';

export default function useExportFileNames({
  outputDir,
  fileFormat,
  filePath,
  fileDuration,
  exportCount,
  currentFileExportCount,
  segmentsToExport,
  formatTimecode,
  isCustomFormatSelected,
  mainFileMeta,
  safeOutputFileName,
  maxLabelLength,
  outputFileNameMinZeroPadding,
}: {
  outputDir: string | undefined,
  fileFormat: string | undefined,
  filePath: string | undefined,
  fileDuration: number | undefined,
  exportCount: number,
  currentFileExportCount: number,
  segmentsToExport: SegmentToExport[],
  formatTimecode: FormatTimecode,
  isCustomFormatSelected: boolean,
  mainFileMeta: { ffprobeMeta: FileFfprobeMeta, stats: FileStats } | undefined,
  safeOutputFileName: boolean,
  maxLabelLength: number,
  outputFileNameMinZeroPadding: number,
}) {
  const generateCutFileNames = useCallback(async (template: string, outDirOverride?: string) => {
    const effectiveOutDir = outDirOverride ?? outputDir;
    invariant(fileFormat != null && effectiveOutDir != null && filePath != null);
    return generateCutFileNamesRaw({ fileDuration, exportCount, currentFileExportCount, segmentsToExport, template, formatTimecode, isCustomFormatSelected, fileFormat, sourceFile: { path: filePath, ...mainFileMeta }, outputDir: effectiveOutDir, safeOutputFileName, maxLabelLength, outputFileNameMinZeroPadding });
  }, [currentFileExportCount, exportCount, fileDuration, fileFormat, filePath, formatTimecode, isCustomFormatSelected, mainFileMeta, maxLabelLength, outputDir, outputFileNameMinZeroPadding, safeOutputFileName, segmentsToExport]);

  const generateCutMergedFileNames = useCallback(async (template: string, outDirOverride?: string) => {
    const effectiveOutDir = outDirOverride ?? outputDir;
    invariant(fileFormat != null && effectiveOutDir != null && filePath != null);
    return generateCutMergedFileNamesRaw({ template, isCustomFormatSelected, fileFormat, sourceFile: { path: filePath, ...mainFileMeta }, outputDir: effectiveOutDir, safeOutputFileName, maxLabelLength, exportCount, currentFileExportCount, segLabels: segmentsToExport.map((seg) => seg.name ?? '') });
  }, [currentFileExportCount, exportCount, fileFormat, filePath, isCustomFormatSelected, mainFileMeta, maxLabelLength, outputDir, safeOutputFileName, segmentsToExport]);

  const generateMergedFileNames = useCallback(async (params: GenerateMergedOutFileNamesParams) => (
    generateMergedFileNamesRaw({ ...params, isCustomFormatSelected, safeOutputFileName, maxLabelLength, exportCount })
  ), [exportCount, isCustomFormatSelected, maxLabelLength, safeOutputFileName]);

  return { generateCutFileNames, generateCutMergedFileNames, generateMergedFileNames };
}
