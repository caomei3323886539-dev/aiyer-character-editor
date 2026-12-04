package com.aiyer.astralarchive

import android.webkit.WebResourceResponse
import java.io.File
import java.io.InputStream
import java.io.RandomAccessFile

internal object AudioResourceResponse {
    fun serve(file: File, mime: String, range: String?): WebResourceResponse {
        val size = file.length()
        val headers = mutableMapOf("Accept-Ranges" to "bytes", "Cache-Control" to "no-cache")
        fun invalid(): WebResourceResponse {
            headers["Content-Range"] = "bytes */$size"
            headers["Content-Length"] = "0"
            return WebResourceResponse(mime, null, 416, "Range Not Satisfiable", headers, java.io.ByteArrayInputStream(byteArrayOf()))
        }
        if (range == null) {
            headers["Content-Length"] = size.toString()
            return WebResourceResponse(mime, null, 200, "OK", headers, file.inputStream())
        }
        val match = Regex("bytes=([0-9]*)-([0-9]*)", RegexOption.IGNORE_CASE).matchEntire(range.trim()) ?: return invalid()
        val (first, last) = match.destructured
        if (size <= 0 || (first.isEmpty() && last.isEmpty())) return invalid()
        val start: Long
        val end: Long
        if (first.isEmpty()) {
            val suffix = last.toLongOrNull() ?: return invalid()
            if (suffix <= 0) return invalid()
            start = size - minOf(size, suffix)
            end = size - 1
        } else {
            start = first.toLongOrNull() ?: return invalid()
            end = if (last.isEmpty()) size - 1 else minOf(last.toLongOrNull() ?: return invalid(), size - 1)
        }
        if (start >= size || end < start) return invalid()
        val length = end - start + 1
        val raf = RandomAccessFile(file, "r")
        try { raf.seek(start) } catch (e: Exception) { raf.close(); throw e }
        val stream = object : InputStream() {
            private var remaining = length
            override fun read(): Int {
                if (remaining == 0L) return -1
                val value = raf.read()
                if (value >= 0) remaining--
                return value
            }
            override fun read(b: ByteArray, off: Int, len: Int): Int {
                if (len == 0) return 0
                if (remaining == 0L) return -1
                val count = raf.read(b, off, minOf(len.toLong(), remaining).toInt())
                if (count > 0) remaining -= count
                return count
            }
            override fun close() = raf.close()
        }
        headers["Content-Length"] = length.toString()
        headers["Content-Range"] = "bytes $start-$end/$size"
        return WebResourceResponse(mime, null, 206, "Partial Content", headers, stream)
    }
}
