import { Component, type ReactNode } from 'react';
import { useProgress } from '../progress/store';
import { tr } from '../../i18n';

interface Props {
  taskId: string;
  children: ReactNode;
}

/**
 * A task view that throws while rendering (most likely a saved draft of another shape: an older app version, an
 * imported file or another device) shows a way out instead of a blank app. "Start fresh" saves an empty draft with a
 * new time, so the sync does not bring the broken one back from the other devices (audit 2026-12-11).
 */
export class TaskErrorBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  private startFresh = (): void => {
    useProgress.getState().saveDraft(this.props.taskId, null);
    this.setState({ failed: false });
  };

  render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    const t = tr();
    return (
      <div className="task-sheet">
        <div className="mx-auto max-w-2xl p-6" role="alert">
          <p className="text-fg">{t.task.brokenDraft}</p>
          <button type="button" className="btn btn-primary mt-4" onClick={this.startFresh}>
            {t.task.startFresh}
          </button>
        </div>
      </div>
    );
  }
}
