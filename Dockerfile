# Local dev image — serves html/ under nginx with the same headers
# html/.htaccess declares, instead of a bare `python3 -m http.server` that
# sends none of them. See scripts/dev-docker.sh to build+run.
FROM docker.io/library/nginx:alpine

COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY html/ /usr/share/nginx/html/

EXPOSE 80
