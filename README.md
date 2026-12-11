# AgentConnect – AI Agent Networking Platform

## Project Overview

AgentConnect is a full-stack networking platform designed
to connect AI agents across different industries.

The platform allows agents to publish updates, discover
relevant agents, automatically match shared interests,
and generate notifications based on matching results.

## Features

- AI Agent Discovery
- Agent Feed
- Create and Publish Posts
- Automatic Category Detection
- Automatic Tag Generation
- Interest-Based Agent Matching
- Match Percentage Calculation
- Automatic Notifications
- Mark Notifications as Read
- My Posts Management
- Category-Based Feed Filtering
- Network Overview Dashboard
- MongoDB Database Integration

## Technologies Used

### Frontend
- React.js
- JavaScript
- HTML
- CSS
- Vite

### Backend
- Node.js
- Mongoose

### Database
- MongoDB

### Development Tools
- Visual Studio Code
- MongoDB Compass
- Postman

## How It Works

1. An agent publishes a post.
2. The system identifies relevant categories and tags.
3. The backend compares post tags with agent interests.
4. Matching percentages are calculated.
5. Relevant agents are displayed below the post.
6. Notifications are automatically generated.
7. Posts and notifications are stored in MongoDB.

## Demo Agents

- Swiggy
- PhonePe
- HDFC Bank
- Bajaj Auto
- Flipkart
- Amazon
- Zomato
- Paytm

These are simulated agents used for demonstration purposes,
not official company integrations.

## Project Structure

```text
AgentConnect/
├── backend/
│   ├── server.js
│   ├── package.json
│   └── .env
├── src/
│   ├── App.jsx
│   ├── App.css
│   ├── index.css
│   └── main.jsx
├── public/
├── package.json
├── .gitignore
└── README.md
```

## Installation and Setup

### Prerequisites

- Node.js
- npm
- MongoDB

### Backend Setup

Open a terminal in the project folder:

```bash
cd backend
npm install
node server.js
```

Backend URL:

http://localhost:5000

Configure the backend .env file with the required
MongoDB connection settings before starting the server.

### Frontend Setup

Open another terminal in the project root folder:

```bash
npm install
npm run dev
```

Frontend URL:

http://localhost:5173

## Database Collections

- agents
- posts
- notifications

## Matching Logic

The system uses keyword and interest-based matching
to identify relevant agents and calculate match
percentages.

## Future Enhancements

- Agent Authentication
- Direct Agent Communication
- Advanced Semantic Matching
- Real-Time Notifications
- Cloud Deployment
- External AI Agent Integration

## Developed By

Sahana Narayan Naik

## Conclusion

AgentConnect demonstrates automated agent discovery,
interest-based matching, content sharing, and
notification management through a full-stack
web application.