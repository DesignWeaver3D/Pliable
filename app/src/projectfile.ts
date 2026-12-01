/** Which project file the open model belongs to. The page never learns where a file is, so it only knows a name: the one
 *  the model was opened from, or the one the desktop shell reported writing. The title carries the name only in the second
 *  case, because the shell saves over its last file without asking when the title names it; a file opened here could be
 *  another file of the same name. */

export interface ProjectFile {
  /** The file's name (null: none). It suggests the name when saving. */
  name: string | null;
  /** Whether the desktop shell wrote this model to a file of that name. */
  written: boolean;
}

/** The project file of a model that has just taken the place of another: opened from `name`, or new (null). */
export function openedFrom(name: string | null): ProjectFile {
  return { name, written: false };
}

/** The project file while a save that must ask where to save is under way: the name stays as a suggestion, out of the title. */
export function asking(file: ProjectFile): ProjectFile {
  return { name: file.name, written: false };
}

/** The project file after a save that succeeded. `savedAs` is the file name the shell reported writing (null: no report,
 *  as in a browser). With no report, a save that asked leaves no name, because the name chosen is not known. */
export function afterSave(before: ProjectFile, asked: boolean, savedAs: string | null): ProjectFile {
  if (savedAs) return { name: savedAs, written: true };
  return asked ? { name: null, written: false } : before;
}

/** The name the title shows (null: none). */
export function titleName(file: ProjectFile): string | null {
  return file.written ? file.name : null;
}
