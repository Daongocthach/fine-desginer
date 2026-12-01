import { BadRequestException } from '@nestjs/common';
import { findScreen, projectScreens } from './agent-tool-data';
import type { AgentTool } from './agent-tool.types';
import { RENDER_PREVIEW_CACHE } from './render-preview';
import { reqString } from './tool-args';

/** Other screens one request may change besides its own. */
export const MAX_OPEN_SCREENS = 10;

/** Tools that move the draft between the screens of the project. */
export const SCREEN_SWITCH_TOOLS: AgentTool[] = [
  {
    name: 'open_screen',
    kind: 'read',
    description:
      'Edit ANOTHER screen of the project in this same request (screen = id or name from list_screens, also a screen create_screen added). Every tool then works on that screen until open_screen switches again; changes of every opened screen are proposed together. Only when the user asks to change that screen. After opening, call get_screen_summary (the first message showed only the starting screen). open_screen the starting screen again to go back.',
    args: '{screen}',
    async run(args, context) {
      const { draft } = context;
      const screen = findScreen(
        await projectScreens(context),
        reqString(args, 'screen', 200),
        'screen',
      );
      const name = screen.name;
      if (screen.id === draft.screen.id)
        return { screen: name, id: screen.id, note: 'Đã ở màn hình này.' };
      if (draft.hasScreen(screen.id)) {
        draft.openScreen({ ...draft.screen, id: screen.id });
      } else if (screen.pending) {
        if (draft.screenStates().length > MAX_OPEN_SCREENS)
          throw new BadRequestException(
            `Tối đa ${MAX_OPEN_SCREENS} màn hình khác mỗi yêu cầu.`,
          );
        const primary = draft
          .screenStates()
          .find((state) => state.screen.id === draft.primaryScreenId)!.screen;
        draft.openScreen(
          {
            id: screen.id,
            projectId: primary.projectId,
            width: primary.width,
            height: primary.height,
            name,
            pending: true,
          },
          { screen: { name }, widgets: [] },
        );
      } else {
        if (!context.loadScreen)
          throw new BadRequestException(
            'Không mở được màn hình khác trong phiên này.',
          );
        if (draft.screenStates().length > MAX_OPEN_SCREENS)
          throw new BadRequestException(
            `Tối đa ${MAX_OPEN_SCREENS} màn hình khác mỗi yêu cầu.`,
          );
        const loaded = await context.loadScreen(screen.id);
        draft.openScreen(loaded.screen, loaded.base);
      }
      // Selection and previews belong to the screen they were made on.
      context.selection = [];
      context.cache.delete(RENDER_PREVIEW_CACHE);
      return {
        screen: name,
        id: screen.id,
        primary: screen.id === draft.primaryScreenId,
        widgets: draft.widgets.length,
        size: `${draft.screen.width}x${draft.screen.height}`,
        next:
          draft.widgets.length > 0
            ? 'get_screen_summary để xem widget của màn hình này.'
            : 'Màn hình trống: dựng bố cục bằng build_layout.',
      };
    },
  },
];
