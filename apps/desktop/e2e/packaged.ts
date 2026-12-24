import desktopPackage from '../package.json';

const arm = process.arch === 'arm64' ? '-arm64' : '';
const programs: Partial<Record<NodeJS.Platform, string>> = {
    darwin: `mac${arm}/Michigo.app/Contents/MacOS/Michigo`,
    win32: `win${arm}-unpacked/Michigo.exe`,
    linux: `linux${arm}-unpacked/michigo`
};

/** The program that `electron-builder --dir` makes for this computer, in its `release` folder. */
export const packagedProgram = `${desktopPackage.version}/${programs[process.platform] ?? ''}`;
