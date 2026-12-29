// Replaces the icon of a Windows executable:
//   node stamp-icon.mjs <app.exe> <icon.ico>
// Needs `npm ci` in this folder.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { NtExecutable, NtExecutableResource } from 'pe-library';
import * as ResEdit from 'resedit';

export function stampIcon(exePath, icoPath) {
    // ignoreCert: a signed exe is accepted, and comes out unsigned.
    const exe = NtExecutable.from(fs.readFileSync(exePath), { ignoreCert: true });
    const res = NtExecutableResource.from(exe);

    // The first icon group is the one Explorer shows.
    const [group] = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
    if (!group) {
        throw new Error(`${exePath} has no icon to replace`);
    }
    const icons = ResEdit.Data.IconFile.from(fs.readFileSync(icoPath)).icons;
    // A file that is no .ico parses as one without images.
    if (icons.length === 0) {
        throw new Error(`${icoPath} holds no images`);
    }
    ResEdit.Resource.IconGroupEntry.replaceIconsForResource(
        res.entries, group.id, group.lang, icons.map((icon) => icon.data));
    res.outputResource(exe);

    // Written beside the exe first, so that a failed write leaves the exe whole.
    const next = `${exePath}.tmp`;
    try {
        fs.writeFileSync(next, Buffer.from(exe.generate()));
        fs.renameSync(next, exePath);
    } finally {
        fs.rmSync(next, { force: true });
    }
}

// Node resolves links in import.meta.url but not in argv[1].
if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
    const [exePath, icoPath] = process.argv.slice(2);
    if (!exePath || !icoPath) {
        console.error('usage: node stamp-icon.mjs <app.exe> <icon.ico>');
        process.exit(2);
    }
    stampIcon(exePath, icoPath);
}
