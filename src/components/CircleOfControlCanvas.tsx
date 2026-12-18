import React from 'react';
import type {
  ControlGroupContent,
  HostTier,
  PaperConfig,
  ThemeId,
} from '../types/print';
import { POSTER_THEME_PALETTES, THEME_OPTIONS } from '../data/posterPresets';
import {
  buildOrganicCirclePath,
  computeClusterLayout,
  wrapCenterHeading,
  wrapCenterSubtitle,
  wrapTextInCircle,
} from '../utils/posterLayout';

export interface CircleOfControlCanvasProps {
  topGroup: ControlGroupContent;
  bottomGroup: ControlGroupContent;
  paper: PaperConfig;
  themeId: ThemeId;
  hostTier?: HostTier;
  sheetWidthClass?: string;
  onRegisterSvg: (pageIndex: number, el: SVGSVGElement | null) => void;
}

interface ClusterSvgProps {
  clusterKey: 'top' | 'bottom';
  group: ControlGroupContent;
  fallbackHeading: string;
  paper: PaperConfig;
  themeId: ThemeId;
}

function renderCluster({
  clusterKey,
  group,
  fallbackHeading,
  paper,
  themeId,
}: ClusterSvgProps) {
  const palette = POSTER_THEME_PALETTES[themeId];
  const isTop = clusterKey === 'top';
  const layout = computeClusterLayout(
    group.items.length,
    clusterKey,
    paper.widthPt,
    paper.heightPt,
    paper.marginPt
  );

  const circleFills = isTop ? palette.topCircleFills : palette.bottomCircleFills;
  const circleStroke = isTop ? palette.topCircleStroke : palette.bottomCircleStroke;
  const circleStrokeWidth = isTop
    ? palette.topCircleStrokeWidth
    : palette.bottomCircleStrokeWidth;
  const circleDash = isTop ? palette.topCircleDash : palette.bottomCircleDash;
  const circleTextFill = isTop ? palette.topTextFill : palette.bottomTextFill;

  const headingBlock = wrapCenterHeading(
    group.heading || fallbackHeading,
    layout.centerClearHalfW
  );
  const subtitleBlock = wrapCenterSubtitle(group.subtitle, layout.centerClearHalfW);

  // Vertically center the heading + subtitle stack around layout.centerY
  const headingTotalH = headingBlock.lines.length * headingBlock.lineHeight;
  const gapAfterHeading = subtitleBlock.lines.length > 0 ? 7 : 0;
  const subtitleTotalH = subtitleBlock.lines.length * subtitleBlock.lineHeight;
  const totalCenterH = headingTotalH + gapAfterHeading + subtitleTotalH;

  const stackTopY = layout.centerY - totalCenterH / 2;
  const firstHeadingBaselineY = stackTopY + headingBlock.fontSize * 0.84;
  const firstSubtitleBaselineY =
    stackTopY + headingTotalH + gapAfterHeading + subtitleBlock.fontSize * 0.84;

  const seedOffset = isTop ? 11 : 53;

  return (
    <g key={clusterKey}>
      {/* Organic Hand-Crafted Vector Circles */}
      {layout.nodes.map((node, idx) => {
        const label = group.items[idx] ?? '';
        const fill = circleFills[idx % circleFills.length];
        const pathData = buildOrganicCirclePath(
          node.cx,
          node.cy,
          node.r,
          seedOffset + idx * 7,
          palette.organicStrength
        );
        const wrapped = wrapTextInCircle(label, node.r);
        const firstLineY =
          node.cy -
          ((wrapped.lines.length - 1) * wrapped.lineHeight) / 2 +
          wrapped.fontSize * 0.34;

        return (
          <g key={`${clusterKey}-circle-${idx}`}>
            <path
              d={pathData}
              fill={fill}
              stroke={circleStroke ?? 'none'}
              strokeWidth={circleStroke ? circleStrokeWidth : 0}
              strokeDasharray={circleDash ?? undefined}
            />
            {wrapped.lines.map((line, lineIdx) => (
              <text
                key={lineIdx}
                x={node.cx}
                y={Number((firstLineY + lineIdx * wrapped.lineHeight).toFixed(2))}
                fill={circleTextFill}
                fontFamily={palette.circleFont}
                fontSize={wrapped.fontSize}
                fontWeight={700}
                textAnchor="middle"
                dominantBaseline="alphabetic"
              >
                {line}
              </text>
            ))}
          </g>
        );
      })}

      {/* Central Heading & Explanatory Subtitle */}
      <g>
        {headingBlock.lines.map((line, lineIdx) => (
          <text
            key={`heading-${lineIdx}`}
            x={layout.centerX}
            y={Number(
              (firstHeadingBaselineY + lineIdx * headingBlock.lineHeight).toFixed(2)
            )}
            fill={palette.headingFill}
            fontFamily={palette.headingFont}
            fontSize={headingBlock.fontSize}
            fontWeight={700}
            letterSpacing={themeId === 'calm-botanical' ? 0.6 : 0.3}
            textAnchor="middle"
            dominantBaseline="alphabetic"
          >
            {line}
          </text>
        ))}

        {subtitleBlock.lines.map((line, lineIdx) => (
          <text
            key={`subtitle-${lineIdx}`}
            x={layout.centerX}
            y={Number(
              (firstSubtitleBaselineY + lineIdx * subtitleBlock.lineHeight).toFixed(2)
            )}
            fill={palette.subtitleFill}
            fontFamily={palette.subtitleFont}
            fontSize={subtitleBlock.fontSize}
            fontWeight={700}
            letterSpacing={0.25}
            textAnchor="middle"
            dominantBaseline="alphabetic"
          >
            {line}
          </text>
        ))}
      </g>
    </g>
  );
}

export function CircleOfControlCanvas({
  topGroup,
  bottomGroup,
  paper,
  themeId,
  hostTier = 'free',
  sheetWidthClass = 'sheet-fit-letter',
  onRegisterSvg,
}: CircleOfControlCanvasProps) {
  const palette = POSTER_THEME_PALETTES[themeId];
  const activeTheme =
    THEME_OPTIONS.find((option) => option.id === themeId) ?? THEME_OPTIONS[0];
  const showFreeWatermark = hostTier !== 'pro' && !activeTheme.isPro;

  const { widthPt, heightPt, marginPt } = paper;
  const centerX = widthPt / 2;
  const footerWatermarkY = heightPt - marginPt - 2;
  const aspectClass =
    paper.id === 'a4' ? 'aspect-[595.28/841.89]' : 'aspect-[612/792]';

  const ariaLabel = `${topGroup.heading || 'I Cannot Control'} and ${
    bottomGroup.heading || 'I Can Control'
  } printable mental health wall poster`;

  return (
    <div
      className={`print-sheet-frame mx-auto shrink-0 overflow-hidden ${aspectClass} ${sheetWidthClass} bg-white shadow-[0_12px_32px_rgba(15,23,42,0.12),0_2px_6px_rgba(15,23,42,0.06)] ring-1 ring-slate-900/8`}
    >
      <svg
        ref={(el) => onRegisterSvg(0, el)}
        xmlns="http://www.w3.org/2000/svg"
        width={widthPt}
        height={heightPt}
        viewBox={`0 0 ${widthPt} ${heightPt}`}
        preserveAspectRatio="xMidYMid meet"
        className="w-full h-auto block"
        role="img"
        aria-label={ariaLabel}
      >
        {/* Full-bleed flat gallery background */}
        <rect x={0} y={0} width={widthPt} height={heightPt} fill={palette.pageFill} />

        {/* Top Cluster: Things I Cannot Control */}
        {renderCluster({
          clusterKey: 'top',
          group: topGroup,
          fallbackHeading: 'I CANNOT CONTROL',
          paper,
          themeId,
        })}

        {/* Bottom Cluster: Things I Can Control */}
        {renderCluster({
          clusterKey: 'bottom',
          group: bottomGroup,
          fallbackHeading: 'I CAN CONTROL',
          paper,
          themeId,
        })}

        {/* Conditional Centered Free-Tier Watermark (Free theme + Free tier only) */}
        {showFreeWatermark ? (
          <text
            x={centerX}
            y={footerWatermarkY}
            fill={palette.watermarkFill}
            fontFamily={palette.subtitleFont}
            fontSize={7.5}
            fontWeight={400}
            letterSpacing={0.4}
            textAnchor="middle"
            dominantBaseline="alphabetic"
          >
            PrintReadyTool.com
          </text>
        ) : null}
      </svg>
    </div>
  );
}
