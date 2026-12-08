/** A small POSIX ustar writer. Exported filenames stay relative to the project. */
export function tarFiles(files) {
  const encoder = new TextEncoder();
  const parts = [];

  for (const { path, source } of files) {
    if (!path || path.startsWith('/') || path.split('/').includes('..')) {
      throw new Error('Invalid export path.');
    }
    const name = encoder.encode(path);
    if (name.length > 100) throw new Error('Export paths must fit within 100 UTF-8 bytes.');

    const data = encoder.encode(source);
    const header = new Uint8Array(512);
    const write = (offset, length, value) => header.set(encoder.encode(value).slice(0, length), offset);
    const octal = (number, length) => number.toString(8).padStart(length - 1, '0') + '\0';

    header.set(name);
    write(100, 8, octal(420, 8));
    write(108, 8, octal(0, 8));
    write(116, 8, octal(0, 8));
    write(124, 12, octal(data.length, 12));
    write(136, 12, octal(Math.floor(Date.now() / 1000), 12));
    header.fill(32, 148, 156);
    header[156] = 48;
    write(257, 6, 'ustar\0');
    write(263, 2, '00');
    const checksum = header.reduce((sum, byte) => sum + byte, 0);
    write(148, 8, checksum.toString(8).padStart(6, '0') + '\0 ');

    parts.push(header, data, new Uint8Array((512 - data.length % 512) % 512));
  }

  parts.push(new Uint8Array(1024));
  return new Blob(parts, { type: 'application/x-tar' });
}
