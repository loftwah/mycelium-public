"""Compare the decoded output of the same nine-picture task on both hosts."""
from pathlib import Path
import subprocess
import sys

def pixels(file):
    if file.read_bytes()[:8] != b'\x89PNG\r\n\x1a\n':
        raise ValueError(f'{file} is not a PNG')
    return subprocess.check_output([
        'ffmpeg', '-v', 'error', '-i', str(file), '-frames:v', '1',
        '-pix_fmt', 'rgba', '-c:v', 'pam', '-f', 'image2pipe', '-',
    ])

if __name__ == '__main__':
    original, candidate = map(Path, sys.argv[1:])
    if original.samefile(candidate):
        sys.exit('Provide two independent exports')
    if pixels(original) != pixels(candidate):
        sys.exit('Image dimensions or pixels differ')
    print('Matching dimensions and pixels for this export only')
