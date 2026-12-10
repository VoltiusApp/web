import React from 'react';
import { Composition } from 'remotion';
import { Trailer, TRAILER_FRAMES } from './Trailer';
import { FPS, H, W } from './theme';
import { Demo, DEMO_FRAMES, DH, DW } from './demo/Demo';
import { DeviceSync, DEVICE_SYNC_FRAMES } from './devices/DeviceSync';
import { FirstRun, FirstRunVertical, FIRST_RUN_FRAMES } from './social/FirstRun';
import { ImportClip, ImportClipVertical, importClipFrames, type ImportSource } from './social/ImportClip';
import { ResumeTransfer, RESUME_TRANSFER_FRAMES } from './social/ResumeTransfer';
import { KillRestore, KillRestoreVertical, KILL_RESTORE_FRAMES } from './social/KillRestore';
import { ThemeSpeedrun, ThemeSpeedrunVertical, THEME_SPEEDRUN_FRAMES } from './social/ThemeSpeedrun';
import { Broadcast, BroadcastVertical, BROADCAST_FRAMES } from './social/Broadcast';
import { SyncClip, SYNC_CLIP_FRAMES } from './social/SyncClip';
import { FreeList, FREE_LIST_FRAMES } from './social/FreeList';
import { HostToHost, HostToHostVertical, HOST_TO_HOST_FRAMES } from './social/HostToHost';
import { Clip, ClipVertical, clipFramesOf, type ClipId } from './social/Clips';
import { PhoneClip, PHONE_CLIP_FRAMES } from './social/PhoneClip';
import { PairClip, PAIR_CLIP_FRAMES } from './social/PairClip';
import { ErDiagram, ER_DIAGRAM_FRAMES } from './campaign/ErDiagram';
import { RelationsTab, RelationsTabVertical, RELATIONS_FRAMES } from './campaign/RelationsTab';
import { QueryExport, QueryExportVertical, QUERY_EXPORT_FRAMES } from './campaign/QueryExport';
import { SshRoute, SshRouteVertical, SSH_ROUTE_FRAMES } from './campaign/SshRoute';
import { TeamInvite, TeamInviteVertical, TEAM_INVITE_FRAMES } from './campaign/TeamInvite';
import { TeamConnectOnly, TeamConnectOnlyVertical, TEAM_CONNECT_ONLY_FRAMES } from './campaign/TeamConnectOnly';
import { TeamAuditLog, TeamAuditLogVertical, TEAM_AUDIT_LOG_FRAMES } from './campaign/TeamAuditLog';
import { TeamViewAs, TeamViewAsVertical, TEAM_VIEW_AS_FRAMES } from './campaign/TeamViewAs';
import { ErDiagramVertical, ER_DIAGRAM_VERTICAL_FRAMES } from './campaign/ErDiagramVertical';
import type { SyncStore } from '../../shared/devices/SyncScene';

export const Root: React.FC = () => (
  <>
    <Composition id="Trailer" component={Trailer} durationInFrames={TRAILER_FRAMES} fps={FPS} width={W} height={H} />
    <Composition
      id="ImportClip"
      component={ImportClip}
      durationInFrames={importClipFrames('termius')}
      fps={FPS}
      width={W}
      height={H}
      defaultProps={{ source: 'termius' as ImportSource }}
      calculateMetadata={({ props }) => ({ durationInFrames: importClipFrames(props.source) })}
    />
    <Composition id="DeviceSync" component={DeviceSync} durationInFrames={DEVICE_SYNC_FRAMES} fps={FPS} width={W} height={H} />
    <Composition id="FirstRun" component={FirstRun} durationInFrames={FIRST_RUN_FRAMES} fps={FPS} width={W} height={H} />
    <Composition id="ResumeTransfer" component={ResumeTransfer} durationInFrames={RESUME_TRANSFER_FRAMES} fps={FPS} width={W} height={H} />
    <Composition id="KillRestore" component={KillRestore} durationInFrames={KILL_RESTORE_FRAMES} fps={FPS} width={W} height={H} />
    <Composition id="ThemeSpeedrun" component={ThemeSpeedrun} durationInFrames={THEME_SPEEDRUN_FRAMES} fps={FPS} width={W} height={H} />
    <Composition id="Broadcast" component={Broadcast} durationInFrames={BROADCAST_FRAMES} fps={FPS} width={W} height={H} />
    <Composition id="SyncClip" component={SyncClip} durationInFrames={SYNC_CLIP_FRAMES} fps={FPS} width={W} height={H} defaultProps={{ store: 'cloud' as SyncStore }} />
    <Composition id="HostToHost" component={HostToHost} durationInFrames={HOST_TO_HOST_FRAMES} fps={FPS} width={W} height={H} defaultProps={{ route: false }} />
    <Composition
      id="Clip"
      component={Clip}
      durationInFrames={clipFramesOf('palette')}
      fps={FPS}
      width={W}
      height={H}
      defaultProps={{ id: 'palette' as ClipId }}
      calculateMetadata={({ props }) => ({ durationInFrames: clipFramesOf(props.id) })}
    />
    <Composition id="PhoneClip" component={PhoneClip} durationInFrames={PHONE_CLIP_FRAMES} fps={FPS} width={W} height={H} />
    <Composition id="PairClip" component={PairClip} durationInFrames={PAIR_CLIP_FRAMES} fps={FPS} width={W} height={H} />
    <Composition id="FreeList" component={FreeList} durationInFrames={FREE_LIST_FRAMES} fps={FPS} width={W} height={H} />
    <Composition id="ErDiagram" component={ErDiagram} durationInFrames={ER_DIAGRAM_FRAMES} fps={FPS} width={W} height={H} />
    <Composition id="RelationsTab" component={RelationsTab} durationInFrames={RELATIONS_FRAMES} fps={FPS} width={W} height={H} />
    <Composition id="RelationsTabVertical" component={RelationsTabVertical} durationInFrames={RELATIONS_FRAMES} fps={FPS} width={1080} height={1920} />
    <Composition id="QueryExport" component={QueryExport} durationInFrames={QUERY_EXPORT_FRAMES} fps={FPS} width={W} height={H} />
    <Composition id="QueryExportVertical" component={QueryExportVertical} durationInFrames={QUERY_EXPORT_FRAMES} fps={FPS} width={1080} height={1920} />
    <Composition id="SshRoute" component={SshRoute} durationInFrames={SSH_ROUTE_FRAMES} fps={FPS} width={W} height={H} />
    <Composition id="SshRouteVertical" component={SshRouteVertical} durationInFrames={SSH_ROUTE_FRAMES} fps={FPS} width={1080} height={1920} />
    <Composition id="TeamInvite" component={TeamInvite} durationInFrames={TEAM_INVITE_FRAMES} fps={FPS} width={W} height={H} />
    <Composition id="TeamInviteVertical" component={TeamInviteVertical} durationInFrames={TEAM_INVITE_FRAMES} fps={FPS} width={1080} height={1920} />
    <Composition id="TeamConnectOnly" component={TeamConnectOnly} durationInFrames={TEAM_CONNECT_ONLY_FRAMES} fps={FPS} width={W} height={H} />
    <Composition id="TeamConnectOnlyVertical" component={TeamConnectOnlyVertical} durationInFrames={TEAM_CONNECT_ONLY_FRAMES} fps={FPS} width={1080} height={1920} />
    <Composition id="TeamAuditLog" component={TeamAuditLog} durationInFrames={TEAM_AUDIT_LOG_FRAMES} fps={FPS} width={W} height={H} />
    <Composition id="TeamAuditLogVertical" component={TeamAuditLogVertical} durationInFrames={TEAM_AUDIT_LOG_FRAMES} fps={FPS} width={1080} height={1920} />
    <Composition id="TeamViewAs" component={TeamViewAs} durationInFrames={TEAM_VIEW_AS_FRAMES} fps={FPS} width={W} height={H} />
    <Composition id="TeamViewAsVertical" component={TeamViewAsVertical} durationInFrames={TEAM_VIEW_AS_FRAMES} fps={FPS} width={1080} height={1920} />
    <Composition id="ErDiagramVertical" component={ErDiagramVertical} durationInFrames={ER_DIAGRAM_VERTICAL_FRAMES} fps={FPS} width={1080} height={1920} />
    {/* 9:16 cuts of the FootageClip clips (YouTube Shorts catch-up), see social/FootageVertical.tsx */}
    <Composition
      id="ImportClipVertical"
      component={ImportClipVertical}
      durationInFrames={importClipFrames('termius')}
      fps={FPS}
      width={1080}
      height={1920}
      defaultProps={{ source: 'termius' as ImportSource }}
      calculateMetadata={({ props }) => ({ durationInFrames: importClipFrames(props.source) })}
    />
    <Composition id="FirstRunVertical" component={FirstRunVertical} durationInFrames={FIRST_RUN_FRAMES} fps={FPS} width={1080} height={1920} />
    <Composition id="KillRestoreVertical" component={KillRestoreVertical} durationInFrames={KILL_RESTORE_FRAMES} fps={FPS} width={1080} height={1920} />
    <Composition id="ThemeSpeedrunVertical" component={ThemeSpeedrunVertical} durationInFrames={THEME_SPEEDRUN_FRAMES} fps={FPS} width={1080} height={1920} />
    <Composition id="BroadcastVertical" component={BroadcastVertical} durationInFrames={BROADCAST_FRAMES} fps={FPS} width={1080} height={1920} />
    <Composition id="HostToHostVertical" component={HostToHostVertical} durationInFrames={HOST_TO_HOST_FRAMES} fps={FPS} width={1080} height={1920} defaultProps={{ route: false }} />
    <Composition
      id="ClipVertical"
      component={ClipVertical}
      durationInFrames={clipFramesOf('palette')}
      fps={FPS}
      width={1080}
      height={1920}
      defaultProps={{ id: 'palette' as ClipId }}
      calculateMetadata={({ props }) => ({ durationInFrames: clipFramesOf(props.id) })}
    />
    <Composition id="Demo" component={Demo} durationInFrames={DEMO_FRAMES} fps={30} width={DW} height={DH} />
  </>
);
