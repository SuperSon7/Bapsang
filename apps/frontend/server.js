const express = require('express');
const path = require('path');

const app = express();
const port = process.env.PORT || 3000;
require('./local-auth')(app);

if (app.get('env') === 'development') {
    const { createProxyMiddleware } = require('http-proxy-middleware');
    app.use(createProxyMiddleware({
        target: process.env.BACKEND_URL || 'http://localhost:8080',
        pathFilter: pathname => pathname === '/api/v1' || pathname.startsWith('/api/v1/'),
        cookieDomainRewrite: '',
        // Spring scopes the cookie to /auth/refresh. Both refresh and logout consume it.
        cookiePathRewrite: { '/auth/refresh': '/api/v1/auth' },
        proxyTimeout: 5000,
        on: {
            error(_error, _req, res) {
                if (res.headersSent) return res.destroy();
                res.status(502).json({ message: 'Local backend unavailable' });
            },
        },
    }));
}

// Main Routes
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/landing', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'landing.html'));
});

app.get('/ruined', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'ruined.html'));
});

app.get('/ruined-detail', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'ruined-detail.html'));
});

// Auth Routes
app.get('/login', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'src', 'features', 'auth', 'pages', 'login', 'login.html'));
});

app.get('/signup', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'src', 'features', 'auth', 'pages', 'signup', 'signup.html'));
});

// Post Routes
app.get('/index', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/main', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/post', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'src', 'features', 'posts', 'pages', 'create', 'create-post.html'));
});

app.get('/post/:postId', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'src', 'features', 'posts', 'pages', 'detail', 'post.html'));
});

app.get('/post/:postId/edit', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'src', 'features', 'posts', 'pages', 'edit', 'update-post.html'));
});

// User Routes
app.get('/user/me', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'src', 'features', 'user', 'pages', 'profile', 'user.html'));
});

app.get('/password', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'src', 'features', 'auth', 'pages', 'settings', 'update-password.html'));
});

app.get('/user/:userId', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'src', 'features', 'user', 'pages', 'profile', 'public-profile.html'));
});

// Serve the browser ESM build from the installed, lockfile-pinned Axios package.
app.use('/assets/lib/axios', express.static(
    path.join(path.dirname(require.resolve('axios/package.json')), 'dist/esm'), { index: false }
));

// Static middleware - must come after route definitions
app.use(express.static(path.join(__dirname, 'public')));

// 404 handler
app.use((req, res) => {
    res.status(404).sendFile(path.join(__dirname, 'public', 'index.html'));
});

const server = app.listen(port, () => {
    if (process.send) {
        process.send('ready');
    }
    console.log(`Server started on port ${server.address().port}`);
});

process.on('SIGINT', () => {
    console.log('SIGINT received. Closing sever...');

    // 시간 제한 PM2 kill_timeout 보다 작게
    setTimeout(() => {
        console.error('Could not close connections in time, forcefully shutting down');
        process.exit(1);
    }, 8000);

    // 기존 요청 처리
    server.close((err) => {
        if (err) {
            console.error(err);
            process.exit(1);
        }
        console.log('Sever closed.');
        process.exit(0);
    });
});
