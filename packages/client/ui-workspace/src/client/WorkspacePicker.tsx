/**
 * Workspace pick/add flow. WorkspacePickFlow is the reusable core (menu +
 * path error dialog) consumed directly by WorkspaceBrowser (same package) and
 * wrapped by WorkspacePicker for the conversation empty-state slot
 * registration and by WorkspacePickerFactory for the `workspace.picker`
 * Factory. Directory picking itself lives in the composed flow package's
 * slot occupant (see the contract module doc): this core only opens the flow,
 * adopts the picked path, and owns the error surface. Adding a workspace has
 * exactly one route — pick a host directory, new or existing — because the
 * occupant's own create-folder affordance already covers creating one.
 */
import type { ReactElement, ReactNode, RefObject } from 'react'
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import {
  Button, focusWithoutRing, IconFolderCloseRegular, IconGlobeOutlineRegular, IconPlusOutlineRegular, Menu, Modal, type MenuEntry,
  // Hemi fork: adoption failures show the shared safe summary (userErrorMessage)
  // rather than the raw Host diagnostic; the flow-reported onError copy is the
  // occupant's own already-localized text and renders unchanged.
  userErrorMessage,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type {
  WorkspaceId, WorkspaceSnapshot, WorkspaceView,
} from '@deepseek-ai/dsh-api-workspace-controller/client'
import { workspaceDisplayTitle } from '@deepseek-ai/dsh-api-workspace-controller/default-workspace'
import type { SnapshotSelectorHook } from '@deepseek-ai/dsh-client-ui-slots/client'
import { TextSearchIndex } from '@deepseek-ai/dsh-util-text-search'
import type { DirectoryFlowOwnerProps, WorkspacePickerFactoryProps, WorkspacePickerProps } from './contract/slots.ts'
import { distinguishingPathSuffixes } from './path-suffix.ts'
import css from './WorkspacePicker.module.css'

const ADD_WORKSPACE = '::add-workspace'
const VISIBLE_WORKSPACE_ROWS = 6

/** Core flow props: the owner supplies popover control and pick semantics. */
export interface WorkspacePickFlowProps {
  /** The standard locale seat, forwarded by whichever slot entry hosts the flow. */
  t: WorkspacePickerProps['t']
  /** Context-menu gesture bindings for the listed Workspace rows (the standard seat). */
  useContextMenu: WorkspacePickerProps['useContextMenu']
  /** Latest action invoked from the shared context menu; this picker's own row closes it. */
  useContextMenuSelection: WorkspacePickerProps['useContextMenuSelection']
  /** Popover visibility (anchor button toggle state, owner-local). */
  open: boolean
  /** The anchor button element — the popover's placement anchor. */
  anchorRef?: RefObject<HTMLElement | null> | undefined
  /** Selector hook over the workspace list (framework standard hook). */
  useWorkspaces: <S>(selector: (state: WorkspaceSnapshot) => S) => S
  /** Adopt a picked host directory as a real Workspace. */
  createWorkspace: (input: { path: string }) => Promise<WorkspaceView>
  /** Bound occupancy selector hook for this surface's directory-flow hole (empty leaves the surface with no add action). */
  useDirectoryFlow: SnapshotSelectorHook<boolean>
  /** Render this surface's directory-flow hole with the owner conversation (the entry's narrowed renderSlot). */
  renderDirectoryFlow: (owner: DirectoryFlowOwnerProps) => ReactNode
  /** Framework renderer and live occupancy for the conversation picker's additional actions. */
  additionalActions?: { available: boolean; renderSlot: WorkspacePickerProps['renderSlot'] }
  /** Connection sources choose a directory before publishing a Workspace selection. */
  additionalConnections?: { available: boolean; renderSlot: WorkspacePickerProps['renderSlot'] }
  /** A real Workspace was picked or created. */
  onPick: (workspaceId: WorkspaceId) => void
  /** Close the popover (outside click / Escape / post-pick). */
  onClose: () => void
  /** Report the picking interaction and adoption occupancy. */
  onBusyChange?: (busy: boolean) => void
  /** Only offer the add action, hide existing workspaces. */
  addOnly?: boolean
  /** Menu opening direction relative to the anchor. */
  side?: 'bottom' | 'top' | 'right'
  /** Currently active workspace (trailing check in the picker list). */
  selectedId?: WorkspaceId | undefined
}

/**
 * Render the pick menu plus the adoption error dialog.
 * @param props - owner-controlled flow props.
 * @returns menu + dialog elements.
 */
export function WorkspacePickFlow({
  t,
  useContextMenu,
  useContextMenuSelection,
  open,
  anchorRef,
  useWorkspaces,
  createWorkspace,
  useDirectoryFlow,
  renderDirectoryFlow,
  additionalActions,
  additionalConnections,
  onPick,
  onClose,
  addOnly = false,
  onBusyChange,
  side = 'bottom',
  selectedId,
}: WorkspacePickFlowProps) {
  // Without an owner-provided anchor, the menu remains hidden.
  const absentAnchor = useRef<HTMLElement>(null)
  // Hemi fork: listed Workspace rows open the sidebar's shared Workspace context menu in place.
  const { getTriggerProps } = useContextMenu()
  const menuOpener = useId()
  const menuSelection = useContextMenuSelection(value => value)
  const handledMenuSelection = useRef(menuSelection?.seq ?? 0)
  // Hemi fork: an action invoked from one of this picker's rows closes the chooser and hands focus back to its anchor.
  useEffect(() => {
    if (menuSelection === null || menuSelection.opener !== menuOpener
      || menuSelection.seq === handledMenuSelection.current) return
    handledMenuSelection.current = menuSelection.seq
    onClose()
    if (anchorRef?.current != null) focusWithoutRing(anchorRef.current, { preventScroll: true })
  }, [menuSelection, menuOpener, onClose, anchorRef])
  const workspaceSnapshot = useWorkspaces(state => state)
  const workspaces = workspaceSnapshot.items
  const showSearch = !addOnly && workspaces.length > 1
  const [query, setQuery] = useState('')
  if ((!open || !showSearch) && query !== '') setQuery('')
  const [errorOpen, setErrorOpen] = useState(false)
  const [modalError, setModalError] = useState<string | null>(null)
  const [flowOpen, setFlowOpen] = useState(false)
  const [pickingFolder, setPickingFolder] = useState(false)
  // One picking interaction at a time: while the flow is open (native chooser
  // pending, browse dialog up) or its pick is being adopted, every other
  // menu action stays disabled — a late outcome must not race a concurrent
  // selection or adoption.
  const flowBusy = flowOpen || pickingFolder
  useEffect(() => { onBusyChange?.(flowBusy) }, [flowBusy, onBusyChange])

  // The occupied hole gates the picking affordance: with no composed flow the
  // entry simply is not there (the seam's documented no-flow default). The
  // framework-bound hook keeps occupancy live: flow plugins activate (and
  // HMR-reload) independently of this menu's renders.
  const flowAvailable = useDirectoryFlow(occupied => occupied)
  // An occupant that unloads mid-interaction leaves nobody to cancel: an
  // open flow over an empty hole withdraws so the menu actions come back.
  // flowOpen is a dependency because the flow can also OPEN over an already
  // empty hole (Choose again after the occupant unloaded with the error
  // dialog up) — that transition must snap back too, not just occupancy loss.
  useEffect(() => {
    if (flowOpen && !flowAvailable) setFlowOpen(false)
  }, [flowOpen, flowAvailable])
  const addEntries: MenuEntry[] = flowAvailable
    ? [{ id: ADD_WORKSPACE, label: t('menu.addWorkspace'), icon: <IconPlusOutlineRegular size={16} />, disabled: flowBusy }]
    : []
  // With workspaces listed, the add action pins below the scroll region
  // (divider + always visible); otherwise it IS the menu.
  const connectionsAvailable = !addOnly && additionalConnections?.available === true
  const pinAdd = !addOnly && (workspaces.length > 0 || connectionsAvailable)
  // The resolved name, not `t`, is the memo dependency: the bound seat keeps
  // its identity across a language switch.
  const defaultWorkspaceName = t('workspace.defaultName')
  const listed = useMemo(() => {
    if (!pinAdd) return []
    const rows = workspaces.map(workspace => ({
      id: workspace.workspaceId,
      // Hemi fork: provider labels stay display-only; Workspace admission and identity are unchanged.
      title: workspace.displayTitle ?? workspaceDisplayTitle(workspace.title, defaultWorkspaceName),
      providerTitle: workspace.displayTitle !== undefined,
      remote: workspace.executionTarget !== undefined,
      path: workspace.path,
      executionTarget: workspace.executionTarget,
    }))
    const suffixes = distinguishingPathSuffixes(rows)
    return rows.map(row => ({ ...row, suffix: suffixes.get(row.id) }))
  }, [pinAdd, workspaces, defaultWorkspaceName])
  const searchIndex = useMemo(() => open && showSearch
    ? new TextSearchIndex(listed, ({ title, path }) => ({ fuzzy: [title], substring: [path] }))
    : undefined, [open, showSearch, listed])
  const matching = searchIndex?.search(query) ?? listed
  const items: MenuEntry[] = pinAdd
    ? matching.map(({ id, title, path, suffix, providerTitle, remote, executionTarget }) => ({
      id,
      // The title gives way first, so the suffix that tells the rows apart
      // stays visible; the native tooltip carries the full path.
      label: suffix === undefined
        ? providerTitle ? <span className={css.providerTitle} title={title}>{title}</span> : title
        : (
          <span className={css.disambiguated} title={path}>
            <span className={providerTitle ? css.providerTitle : css.title} title={title}>{title}</span>
            {' '}
            <span className={css.pathSuffix}>{suffix}</span>
          </span>
        ),
      // Hemi fork: icon identity follows the execution reference, not the directory spelling or display name.
      icon: remote ? <IconGlobeOutlineRegular size={16} /> : <IconFolderCloseRegular size={16} />,
      disabled: flowBusy,
      // Hemi fork: a listed Workspace opens its row's shared context menu without selecting it.
      contextMenuProps: getTriggerProps(flowBusy ? undefined : {
        kind: 'workspace',
        value: {
          workspaceId: id, path, displayTitle: title,
          ...executionTarget === undefined ? {} : { executionTarget },
        },
      }, undefined, menuOpener),
    }))
    : addEntries
  // Nothing listed and nothing to add with (a composition that mounts this
  // package without any directory-picker): an empty popover would claim a
  // choice that does not exist, so the anchor gesture shows nothing at all.
  // Hemi fork: contributed actions remain usable without local Workspaces or a directory picker.
  const additionalActionsAvailable = additionalActions?.available === true || connectionsAvailable
  // Withdrawing a choice must not turn an open menu gesture into a directory request.
  const [offeredAdditionalActions, setOfferedAdditionalActions] = useState(open && additionalActionsAvailable)
  if (!open && offeredAdditionalActions) setOfferedAdditionalActions(false)
  else if (open && additionalActionsAvailable && !offeredAdditionalActions) setOfferedAdditionalActions(true)
  // With workspaces listed the search miss keeps the popover up (search + add stay visible),
  // so only a genuinely empty surface counts as empty.
  const menuIsEmpty = !pinAdd && addEntries.length === 0 && !additionalActionsAvailable

  const closeModal = useCallback((): void => {
    setErrorOpen(false)
    setModalError(null)
  }, [])

  /** Adopt a picked directory; failures land in the folder-error dialog (Choose again reopens the flow). */
  const adoptDirectory = (path: string): Promise<void> =>
    createWorkspace({ path }).then((workspace) => {
      setFlowOpen(false)
      onPick(workspace.workspaceId)
    }).catch((reason: unknown) => {
      setModalError(userErrorMessage(t, reason))
      setFlowOpen(false)
      setErrorOpen(true)
    })

  const openDirectoryFlow = useCallback((): void => {
    onClose()
    setErrorOpen(false)
    setModalError(null)
    setFlowOpen(true)
  }, [onClose])

  // A menu exists to disambiguate between targets. With no workspaces listed
  // and the add action the only entry left, the anchor gesture IS that action:
  // a one-row popover would cost a click and offer nothing to choose between.
  // The owner's open request is consumed the same way selecting the entry
  // would consume it (close the popover, raise the flow). An empty list is
  // only final once the baseline lands — until then the menu stays up with its
  // loading status instead of jumping into a flow the arriving list would have
  // made unnecessary; the add-only surface lists nothing and never waits.
  const listSettled = addOnly || workspaceSnapshot.phase === 'ready'
  const addIsTheOnlyEntry = !pinAdd && listSettled && addEntries.length === 1 && !additionalActionsAvailable && !offeredAdditionalActions
  // `flowBusy` gates this exactly as it disables the equivalent menu entry: a
  // pick still being adopted owns the surface until it settles.
  useEffect(() => {
    if (open && addIsTheOnlyEntry && !flowBusy) openDirectoryFlow()
  }, [open, addIsTheOnlyEntry, flowBusy, openDirectoryFlow])

  /** Owner side of the flow conversation: adopt keeps the flow open (busy) until the Host answers. */
  const flowOwner: DirectoryFlowOwnerProps = {
    open: flowOpen,
    busy: pickingFolder,
    onPicked: (path) => {
      setPickingFolder(true)
      void adoptDirectory(path).finally(() => { setPickingFolder(false) })
    },
    onCancel: () => { setFlowOpen(false) },
    onError: (message) => {
      setFlowOpen(false)
      setModalError(message)
      setErrorOpen(true)
    },
  }

  const handleSelect = useCallback((id: string): void => {
    if (id === ADD_WORKSPACE) {
      openDirectoryFlow()
      return
    }
    onPick(id as WorkspaceId)
  }, [onPick, openDirectoryFlow])

  const dismissAdditionalAction = (): void => {
    onClose()
    // The next dialog captures its return target before the menu's queued focus restoration.
    if (anchorRef?.current != null) focusWithoutRing(anchorRef.current, { preventScroll: true })
  }
  const extraConnections = connectionsAvailable
    ? additionalConnections.renderSlot('conversation.hero.workspace.connections', {
      onDismiss: dismissAdditionalAction, disabled: flowBusy, onPicked: onPick,
    })
    : null
  const extraActions = additionalActions?.available
    ? additionalActions.renderSlot('conversation.hero.workspace.add.actions', { onDismiss: dismissAdditionalAction, disabled: flowBusy })
    : null

  return (
    <>
      <Menu
        open={open && !addIsTheOnlyEntry && !menuIsEmpty}
        anchor={null}
        items={items}
        {...pinAdd ? { children: extraConnections, footer: addEntries, footerChildren: extraActions }
          : { children: <>{extraConnections}{extraActions}</> }}
        search={showSearch ? {
          label: t('picker.search'),
          value: query,
          onChange: setQuery,
          emptyMessage: t('picker.noResults'),
          skipAutoFocusOnTouch: true,
        } : undefined}
        maxVisibleRows={pinAdd ? VISIBLE_WORKSPACE_ROWS : undefined}
        selectedId={selectedId}
        onSelect={handleSelect}
        onClose={onClose}
        side={side}
        portal
        anchorRef={anchorRef ?? absentAnchor}
      />
      {open && !addIsTheOnlyEntry && !menuIsEmpty && workspaceSnapshot.phase === 'pending' && <div className={css.menuStatus} role="status">{t('picker.loading')}</div>}
      {renderDirectoryFlow(flowOwner)}
      <Modal
        open={errorOpen}
        onClose={closeModal}
        closeLabel={t('close')}
        title={t('folderError.title')}
        footer={(
          <>
            <Button variant="outline" className={css.modalAction} onClick={closeModal}>{t('cancel')}</Button>
            {/* Retrying needs an occupant to serve the flow; without one the
              * button would open a flow nobody can answer or cancel. */}
            <Button variant="primary" className={css.modalAction} disabled={!flowAvailable} onClick={openDirectoryFlow}>{t('folderError.retry')}</Button>
          </>
        )}
      >
        <div className={css.modalError} role="alert">{modalError}</div>
      </Modal>
    </>
  )
}

/**
 * The flow inputs both picker surfaces forward unchanged; each surface
 * supplies only the render function of its own directory-flow hole.
 */
type PickerSurfaceProps = Pick<
  WorkspacePickFlowProps,
  't' | 'open' | 'anchorRef' | 'useWorkspaces' | 'createWorkspace' | 'useDirectoryFlow' | 'selectedId' | 'onPick' | 'onClose'
  | 'useContextMenu' | 'useContextMenuSelection'
>

function surfaceFlow(
  { t, open, anchorRef, useWorkspaces, createWorkspace, useDirectoryFlow, selectedId, onPick, onClose,
    useContextMenu, useContextMenuSelection }: PickerSurfaceProps,
  renderDirectoryFlow: WorkspacePickFlowProps['renderDirectoryFlow'],
  // Hemi fork: only the conversation picker carries the add-actions and connections slots; the Factory surface has none.
  extras?: Pick<WorkspacePickFlowProps, 'additionalActions' | 'additionalConnections'>,
): ReactElement {
  return (
    <WorkspacePickFlow
      t={t}
      useContextMenu={useContextMenu}
      useContextMenuSelection={useContextMenuSelection}
      open={open}
      anchorRef={anchorRef}
      useWorkspaces={useWorkspaces}
      createWorkspace={createWorkspace}
      useDirectoryFlow={useDirectoryFlow}
      renderDirectoryFlow={renderDirectoryFlow}
      {...extras === undefined ? {} : extras}
      selectedId={selectedId}
      onPick={onPick}
      onClose={onClose}
    />
  )
}

/**
 * The conversation empty-state registration: adapts the owner share to the
 * core flow (all state and semantics live in the flow / the owner).
 * @param props - empty-state slot props (owner share + injected creation callback).
 * @returns the flow element.
 */
export function WorkspacePicker(props: WorkspacePickerProps) {
  const { renderSlot, useAddActions, useConnections } = props
  // Hemi fork: occupancy of the add-actions and connections slots rides the owner share of this surface only.
  const additionalActionsAvailable = useAddActions(occupied => occupied)
  const connectionsAvailable = useConnections(occupied => occupied)
  return surfaceFlow(props, owner => renderSlot('conversation.hero.workspace.directoryFlow', owner), {
    additionalActions: { available: additionalActionsAvailable, renderSlot },
    additionalConnections: { available: connectionsAvailable, renderSlot },
  })
}

/**
 * The `workspace.picker` Factory definition: the same flow for another
 * plugin's surface, under the Factory's own directory-flow hole.
 * @param props - caller input, injected creation share, and the locale seat.
 * @returns the flow element.
 */
export function WorkspacePickerFactory(props: WorkspacePickerFactoryProps) {
  const { renderSlot } = props
  return surfaceFlow(props, owner => renderSlot('workspace.picker.directoryFlow', owner))
}
