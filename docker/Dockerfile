# DSH 中转（dsh-relay）的容器镜像。
#
# 上游发的是静态链接的 musl 单文件二进制（Release 资产 dsh-relay-linux-x86_64），
# 所以这里不编译：workflow 把资产下到 dist/ 当构建上下文，这里只负责收进镜像、
# 核对 sha256、验一次真的能跑，并把容器里必须覆盖的运行参数写死。
FROM alpine:3.22

ARG VERSION
ARG SHA256

LABEL org.opencontainers.image.title="dsh-relay" \
      org.opencontainers.image.description="DSH Mobile 中转（dsh-relay ${VERSION}，纯转发）" \
      org.opencontainers.image.version="${VERSION}" \
      org.opencontainers.image.source="https://github.com/lyzz0612/cloud-workspace"

COPY dist/dsh-relay-linux-x86_64 /usr/local/bin/dsh-relay

# sha256 由 workflow 从 Release 资产算出后传进来。两道校验都过才算这份二进制可信：
# 字节没被动过，而且它自己报的版本就是我们要的那一版。
RUN echo "${SHA256}  /usr/local/bin/dsh-relay" | sha256sum -c - \
    && chmod 0755 /usr/local/bin/dsh-relay \
    && [ "$(dsh-relay --version)" = "dsh-relay ${VERSION}" ]

# HOST 上游默认 127.0.0.1，容器里不覆盖的话外面连不进来。
# SELF_UPDATE 必须关：镜像要不可变，升级靠换镜像，而不是让容器里的进程替换自己。
ENV HOST=0.0.0.0 \
    PORT=18788 \
    SELF_UPDATE=0

# 控制台数据库、自动生成的隧道注册密钥都落在数据目录，挂卷才不会重启即丢。
RUN mkdir -p /data && chown 10001:10001 /data
VOLUME ["/data"]

USER 10001:10001
EXPOSE 18788

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD wget -q -O /dev/null "http://127.0.0.1:${PORT}/healthz" || exit 1

CMD ["/usr/local/bin/dsh-relay"]
