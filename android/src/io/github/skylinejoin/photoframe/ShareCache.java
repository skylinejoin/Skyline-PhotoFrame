package io.github.skylinejoin.photoframe;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.HashMap;
import java.util.Map;

final class ShareCache {
    interface Source {
        InputStream open() throws IOException;
    }

    private static final class Photo {
        final File file;
        final long size;

        Photo(File file, long size) {
            this.file = file;
            this.size = size;
        }
    }

    private final File directory;
    private final int itemLimit;
    private final long byteLimit;
    private final long fileLimit;
    private final Map<String, Photo> pending = new HashMap<>();
    private long reservedBytes;
    private int reservedItems;
    private volatile boolean closed;

    ShareCache(File directory, int itemLimit, long byteLimit, long fileLimit) {
        this.directory = directory;
        this.itemLimit = itemLimit;
        this.byteLimit = byteLimit;
        this.fileLimit = fileLimit;
    }

    boolean store(String key, Source input) throws IOException {
        final long allowance;
        synchronized (this) {
            if (closed || reservedItems >= itemLimit || pending.containsKey(key)) return false;
            allowance = Math.min(fileLimit, byteLimit - reservedBytes);
            if (allowance <= 0) return false;
            reservedBytes += allowance;
            reservedItems++;
        }
        File temporary = null;
        long size = 0;
        boolean kept = false;
        try {
            try (InputStream stream = input.open()) {
                if (stream == null) return false;
                if (!directory.isDirectory() && !directory.mkdirs() && !directory.isDirectory()) return false;
                temporary = File.createTempFile("photo-", ".tmp", directory);
                try (OutputStream output = new FileOutputStream(temporary)) {
                    byte[] buffer = new byte[64 * 1024];
                    int count;
                    while ((count = stream.read(buffer)) != -1) {
                        if (closed || count > allowance - size) return false;
                        output.write(buffer, 0, count);
                        size += count;
                    }
                }
            }
            synchronized (this) {
                if (closed || size == 0 || pending.containsKey(key)) return false;
                pending.put(key, new Photo(temporary, size));
                kept = true;
            }
            return true;
        } finally {
            if (!kept && temporary != null) temporary.delete();
            synchronized (this) {
                reservedBytes -= allowance - (kept ? size : 0);
                if (!kept) reservedItems--;
            }
        }
    }

    InputStream take(String key) throws IOException {
        final Photo photo;
        synchronized (this) {
            photo = pending.remove(key);
        }
        if (photo == null) return null;
        try {
            return new FilterInputStream(new FileInputStream(photo.file)) {
                private boolean released;

                @Override public synchronized void close() throws IOException {
                    if (released) return;
                    released = true;
                    try { super.close(); }
                    finally { release(photo); }
                }
            };
        } catch (IOException | RuntimeException error) {
            release(photo);
            throw error;
        }
    }

    private synchronized void release(Photo photo) {
        photo.file.delete();
        reservedBytes -= photo.size;
        reservedItems--;
    }

    synchronized void close() {
        closed = true;
        for (Photo photo : pending.values()) release(photo);
        pending.clear();
    }
}
