(function () {
    const dbName = 'GobletVideoLibrary';
    const storeName = 'videos';
    const adStoreName = 'ads';

    function openDatabase() {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open(dbName, 2);
            request.onupgradeneeded = () => {
                const db = request.result;
                if (!db.objectStoreNames.contains(storeName)) {
                    db.createObjectStore(storeName, { keyPath: 'id' });
                }
                if (!db.objectStoreNames.contains(adStoreName)) {
                    db.createObjectStore(adStoreName, { keyPath: 'id' });
                }
            };
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    function dbAction(mode, action, targetStoreName) {
        return openDatabase().then(db => new Promise((resolve, reject) => {
            const transaction = db.transaction(targetStoreName || storeName, mode);
            const store = transaction.objectStore(targetStoreName || storeName);
            const request = action(store);
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        }));
    }

    function getYouTubeId(url) {
        try {
            const parsed = new URL(url);
            if (parsed.hostname === 'youtu.be') return parsed.pathname.slice(1);
            if (parsed.hostname.includes('youtube.com')) {
                const videoId = parsed.searchParams.get('v');
                if (videoId) return videoId;
                const parts = parsed.pathname.split('/').filter(Boolean);
                if (parts[0] === 'shorts' || parts[0] === 'embed') return parts[1] || null;
            }
        } catch (_) {}
        return null;
    }

    function escapeHtml(value) {
        const element = document.createElement('span');
        element.textContent = value;
        return element.innerHTML;
    }

    function makeShareSlug(title) {
        const slug = title
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '')
            .slice(0, 32);
        return (slug || 'video') + '-' + Date.now().toString(36);
    }

    async function publishVideo() {
        const titleInput = document.getElementById('video-title');
        const descriptionInput = document.getElementById('video-description');
        const fileInput = document.getElementById('video-file');
        const urlInput = document.getElementById('video-url');
        const status = document.getElementById('video-status');
        const title = titleInput.value.trim();
        const description = descriptionInput.value.trim();
        const file = fileInput.files[0];
        const url = urlInput.value.trim();

        if (!title) {
            status.textContent = 'Wpisz tytuł filmu.';
            return;
        }
        if (!file && !url) {
            status.textContent = 'Wybierz plik lub wklej link YouTube.';
            return;
        }
        if (url && !getYouTubeId(url)) {
            status.textContent = 'Obecnie obsługiwane są tylko linki YouTube.';
            return;
        }

        status.textContent = 'Publikowanie...';
        try {
            await dbAction('readwrite', store => store.put({
                id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
                slug: makeShareSlug(title),
                title,
                description,
                blob: file || null,
                url: url || null,
                createdAt: Date.now()
            }));
            titleInput.value = '';
            descriptionInput.value = '';
            fileInput.value = '';
            urlInput.value = '';
            status.textContent = 'Opublikowano.';
            await renderVideos();
        } catch (error) {
            status.textContent = 'Nie udało się opublikować filmu: ' + error.message;
        }
    }

    async function deleteVideo(id) {
        await dbAction('readwrite', store => store.delete(id));
        await renderVideos();
    }

    async function renderVideos() {
        const grid = document.getElementById('video-grid');
        if (!grid) return;

        let videos = [];
        try {
            videos = await dbAction('readonly', store => store.getAll());
        } catch (_) {
            grid.innerHTML = '<p>Nie udało się odczytać biblioteki filmów.</p>';
            return;
        }

        videos.sort((a, b) => b.createdAt - a.createdAt);
        grid.replaceChildren();

        if (!videos.length) {
            grid.innerHTML = '<div class="box">Brak opublikowanych filmów.</div>';
            return;
        }

        for (const video of videos) {
            const card = document.createElement('article');
            card.className = 'video-card';

            if (video.url) {
                const iframe = document.createElement('iframe');
                iframe.src = 'https://www.youtube.com/embed/' + encodeURIComponent(getYouTubeId(video.url));
                iframe.title = video.title;
                iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
                iframe.allowFullscreen = true;
                card.appendChild(iframe);
            } else if (video.blob) {
                const player = document.createElement('video');
                player.controls = true;
                player.preload = 'metadata';
                player.src = URL.createObjectURL(video.blob);
                card.appendChild(player);
            }

            const body = document.createElement('div');
            body.className = 'video-card-body';
            body.innerHTML =
                '<h3>' + escapeHtml(video.title) + '</h3>' +
                '<p>' + escapeHtml(video.description || 'Brak opisu') + '</p>';

            const actions = document.createElement('div');
            actions.className = 'video-actions';

            const shareButton = document.createElement('button');
            shareButton.className = 'btn btn-blue';
            shareButton.type = 'button';
            shareButton.textContent = 'Skopiuj link';
            shareButton.onclick = async () => {
                const slug = video.slug || makeShareSlug(video.title);
                if (!video.slug) {
                    video.slug = slug;
                    await dbAction('readwrite', store => store.put(video));
                }
                const shareUrl = new URL(
                    'share/' + encodeURIComponent(slug) + '.html',
                    window.location.href
                ).href;
                if (navigator.share) {
                    await navigator.share({ title: video.title, url: shareUrl });
                } else {
                    await navigator.clipboard.writeText(shareUrl);
                    shareButton.textContent = 'Skopiowano';
                }
            };
            actions.appendChild(shareButton);

            if (video.url) {
                const youtubeButton = document.createElement('a');
                youtubeButton.className = 'btn';
                youtubeButton.textContent = 'Otwórz YouTube';
                youtubeButton.href = video.url;
                youtubeButton.target = '_blank';
                youtubeButton.rel = 'noopener';
                actions.appendChild(youtubeButton);
            }

            const deleteButton = document.createElement('button');
            deleteButton.className = 'btn btn-red';
            deleteButton.type = 'button';
            deleteButton.textContent = 'Usuń';
            deleteButton.onclick = () => deleteVideo(video.id);
            actions.appendChild(deleteButton);

            body.appendChild(actions);
            card.appendChild(body);
            grid.appendChild(card);
        }
    }

    document.getElementById('publish-video').addEventListener('click', publishVideo);
    async function publishAd() {
        const titleInput = document.getElementById('ad-title');
        const targetInput = document.getElementById('ad-url');
        const imageInput = document.getElementById('ad-image');
        const imageUrlInput = document.getElementById('ad-image-url');
        const status = document.getElementById('ad-status');
        const title = titleInput.value.trim();
        const targetUrl = targetInput.value.trim();
        const imageFile = imageInput.files[0];
        const imageUrl = imageUrlInput.value.trim();

        if (!title) {
            status.textContent = 'Wpisz nazwę reklamy.';
            return;
        }
        if (!imageFile && !imageUrl) {
            status.textContent = 'Dodaj obrazek lub link do obrazka.';
            return;
        }

        try {
            await dbAction('readwrite', store => store.put({
                id: 'main',
                title,
                targetUrl,
                imageFile: imageFile || null,
                imageUrl,
                createdAt: Date.now()
            }), adStoreName);
            titleInput.value = '';
            targetInput.value = '';
            imageInput.value = '';
            imageUrlInput.value = '';
            status.textContent = 'Reklama opublikowana.';
            await renderAd();
        } catch (error) {
            status.textContent = 'Nie udało się opublikować reklamy: ' + error.message;
        }
    }

    async function renderAd() {
        const preview = document.getElementById('ad-preview');
        if (!preview) return;
        try {
            const ad = await dbAction('readonly', store => store.get('main'), adStoreName);
            if (!ad) {
                preview.textContent = 'Brak opublikowanej reklamy.';
                return;
            }
            preview.replaceChildren();
            let link;
            if (ad.targetUrl) {
                link = document.createElement('a');
                link.href = ad.targetUrl;
                link.target = '_blank';
                link.rel = 'noopener';
            } else {
                link = document.createElement('span');
            }
            if (ad.imageFile) {
                const image = document.createElement('img');
                image.src = URL.createObjectURL(ad.imageFile);
                image.alt = ad.title;
                link.appendChild(image);
            } else if (ad.imageUrl) {
                const image = document.createElement('img');
                image.src = ad.imageUrl;
                image.alt = ad.title;
                link.appendChild(image);
            }
            const title = document.createElement('p');
            title.textContent = ad.title;
            link.appendChild(title);
            preview.appendChild(link);
        } catch (_) {
            preview.textContent = 'Nie udało się odczytać reklamy.';
        }
    }

    document.getElementById('publish-ad').addEventListener('click', publishAd);
    document.addEventListener('DOMContentLoaded', renderVideos);
    document.addEventListener('DOMContentLoaded', renderAd);
    window.addEventListener('pageshow', renderVideos);
    window.addEventListener('pageshow', renderAd);
})();
