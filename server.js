const express = require('express');
const fetch = require('node-fetch');
const axios = require('axios');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

app.post('/push-to-notion', async (req, res) => {
    try {
        const { notionToken, payload } = req.body;

        const response = await axios.post('https://api.notion.com/v1/pages', payload, {
            headers: {
                'Authorization': `Bearer ${notionToken}`,
                'Content-Type': 'application/json',
                'Notion-Version': '2022-06-28'
            }
        });

        res.status(response.status).json(response.data);

    } catch (err) {
        console.log(err);

        res.status(500).json({ error: err.message });
    }
});

app.post('/query-notion-database', async (req, res) => {
    try {
        const { notionToken, databaseId, payload } = req.body;

        const response = await axios.post(`https://api.notion.com/v1/databases/${databaseId}/query`, payload || {}, {
            headers: {
                'Authorization': `Bearer ${notionToken}`,
                'Content-Type': 'application/json',
                'Notion-Version': '2022-06-28'
            }
        });

        res.status(response.status).json(response.data);

    } catch (err) {
        console.log(err);

        res.status(500).json({ error: err.message });
    }
});

app.listen(3000, () => console.log('Server running on port 3000'));