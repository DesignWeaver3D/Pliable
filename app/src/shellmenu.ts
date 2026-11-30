/** The desktop app's File menu runs the page's own file commands. The shell has no way to call the page except by a line of
 *  script, so a menu item calls `__pliableMenu(id)`; only the commands listed here can be run that way. */

export const FILE_COMMAND_IDS = ["file.new", "file.open", "file.save", "file.saveAs"] as const;
export type FileCommandId = (typeof FILE_COMMAND_IDS)[number];

export interface MenuWindow {
  __pliableMenu?: (id: string) => void;
}

/** Let the shell's menu run `commands`. Any other id is ignored. */
export function installShellMenu(w: MenuWindow, commands: Record<FileCommandId, () => void>): void {
  w.__pliableMenu = (id) => {
    if ((FILE_COMMAND_IDS as readonly string[]).includes(id)) commands[id as FileCommandId]();
  };
}
