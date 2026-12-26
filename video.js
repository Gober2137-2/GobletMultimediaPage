(function () {
    const dbName = 'GobletVideoLibrary';
    const storeName = 'videos';

    function openDatabase() {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open(dbName, 1);
            request.onupgradeneeded = () => {
                const db = request.result;
                if (!db.objectStoreNames.contains(storeName)) {
                    db.createObjectStore(storeName, { keyPath: 'id' });
                }
            };
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    }

    function dbAction(mode, action) {
        return openDatabase().then(db => new Promise((resolve, reject) => {
            const transaction = db.transaction(storeName, mode);
            const store = transaction.objectStore(storeName);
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

            if (video.url) {
                const shareButton = document.createElement('button');
                shareButton.className = 'btn btn-blue';
                shareButton.type = 'button';
                shareButton.textContent = 'Udostępnij';
                shareButton.onclick = async () => {
                    const shareUrl = video.url;
                    if (navigator.share) {
                        await navigator.share({ title: video.title, url: shareUrl });
                    } else {
                        await navigator.clipboard.writeText(shareUrl);
                        shareButton.textContent = 'Skopiowano';
                    }
                };
                actions.appendChild(shareButton);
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
    document.addEventListener('DOMContentLoaded', renderVideos);
    window.addEventListener('pageshow', renderVideos);
})();
