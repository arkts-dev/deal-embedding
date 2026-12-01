#!/usr/bin/env python3
"""One bounded compiler request. The caller owns the worker; never reconnect or retry."""
import os
import signal
import socket
import struct
import sys
import time


def invoke(args, seconds):
    def kill_worker():
        try:
            os.kill(int(os.environ['DEAL_TEST_COMPILER_PID']), signal.SIGKILL)
        except ProcessLookupError:
            pass

    def interrupted(signum, _frame):
        kill_worker()
        raise SystemExit(128 + signum)

    signal.signal(signal.SIGTERM, interrupted)
    signal.signal(signal.SIGINT, interrupted)
    deadline = time.monotonic() + max(0.1, seconds - 0.1)

    def remaining():
        left = deadline - time.monotonic()
        if left <= 0:
            raise TimeoutError('Compiler worker request timed out')
        return left

    def read(count):
        data = bytearray()
        while len(data) < count:
            connection.settimeout(remaining())
            part = connection.recv(count - len(data))
            if not part:
                raise EOFError('Compiler worker closed before replying')
            data.extend(part)
        return bytes(data)

    try:
        with socket.socket(socket.AF_UNIX) as connection:
            connection.settimeout(remaining())
            connection.connect(os.environ['DEAL_TEST_COMPILER_SOCKET'])
            for argument in args:
                data = argument.encode('utf-8')
                connection.settimeout(remaining())
                connection.sendall(struct.pack('!I', len(data)) + data)
            status, = struct.unpack('!I', read(4))
            for stream in (sys.stdout, sys.stderr):
                length, = struct.unpack('!I', read(4))
                if length > 16 * 1024 * 1024:
                    raise ValueError('Oversized compiler reply')
                stream.write(read(length).decode('utf-8'))
            return status
    except (OSError, EOFError, ValueError):
        # A timed-out compile must not keep running or answer a later request. The owner reaps it.
        kill_worker()
        raise


if __name__ == '__main__':
    sys.exit(invoke(sys.argv[2:], float(sys.argv[1])))
