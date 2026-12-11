/* global require, process, __dirname */

const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const path = require('path');

require('dotenv').config({
  path: path.join(__dirname, '.env')
});

const app = express();
const PORT = process.env.PORT || 5000;

// ==============================
// Middleware
// ==============================

app.use(cors({
  origin: 'http://localhost:5173'
}));

app.use(express.json());

// ==============================
// Agent Schema
// ==============================

const agentSchema = new mongoose.Schema(
  {
    company: {
      type: String,
      required: true,
      unique: true,
      trim: true
    },
    interests: {
      type: [String],
      required: true
    },
    description: {
      type: String,
      default: ''
    }
  },
  {
    timestamps: true
  }
);

const Agent = mongoose.model('Agent', agentSchema);

// ==============================
// Post Schema
// ==============================

const postSchema = new mongoose.Schema(
  {
    company: {
      type: String,
      required: true,
      trim: true
    },
    content: {
      type: String,
      required: true,
      trim: true
    },
    category: {
      type: String,
      default: 'General'
    },
    tags: {
      type: [String],
      default: []
    },
    likes: {
      type: Number,
      default: 0
    },
    comments: {
      type: Number,
      default: 0
    }
  },
  {
    timestamps: true
  }
);

const Post = mongoose.model('Post', postSchema);

// Notification Schema
const notificationSchema = new mongoose.Schema({
  postId: { type: mongoose.Schema.Types.ObjectId, ref: 'Post', required: true },
  agentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Agent', required: true },
  company: String,
  sender: String,
  content: String,
  matchedInterests: [String],
  matchPercentage: Number,
  read: { type: Boolean, default: false }
}, { timestamps: true });
notificationSchema.index({ postId: 1, agentId: 1 }, { unique: true });
const Notification = mongoose.model('Notification', notificationSchema);

async function createNotifications(post, matches) {
  for (const match of matches) {
    await Notification.updateOne(
      { postId: post._id, agentId: match.agentId },
      { $setOnInsert: {
        company: match.company,
        sender: post.company,
        content: post.content,
        matchedInterests: match.matchedInterests,
        matchPercentage: match.matchPercentage,
        read: false
      } },
      { upsert: true }
    );
  }
}

async function syncNotifications() {
  const agents = await Agent.find().lean();
  const posts = await Post.find().lean();
  for (const post of posts) {
    await createNotifications(post, calculateMatches(post, agents));
  }
}

app.get('/api/notifications', async (req, res) => {
  try {
    const filter = {};
    if (req.query.agentId !== undefined) {
      if (typeof req.query.agentId !== 'string' || !mongoose.isValidObjectId(req.query.agentId)) {
        return res.status(400).json({ message: 'Invalid agent ID' });
      }
      filter.agentId = req.query.agentId;
    }
    const notifications = await Notification.find(filter).sort({ createdAt: -1 }).lean();
    res.json(notifications);
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ message: 'Failed to fetch notifications' });
  }
});

app.patch('/api/notifications/:id/read', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid notification ID' });
    }
    const notification = await Notification.findByIdAndUpdate(
      req.params.id, { $set: { read: true } }, { returnDocument: 'after' }
    );
    if (!notification) return res.status(404).json({ message: 'Notification not found' });
    res.json(notification);
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ message: 'Failed to mark notification as read' });
  }
});


// ==============================
// Sample AI Agents
// ==============================

const sampleAgents = [
  {
    company: 'Swiggy',
    interests: ['food', 'delivery', 'offers'],
    description: 'Food delivery and restaurant offers'
  },
  {
    company: 'PhonePe',
    interests: ['payments', 'upi', 'cashback', 'offers'],
    description: 'Digital payments and cashback offers'
  },
  {
    company: 'HDFC Bank',
    interests: ['banking', 'cards', 'payments', 'offers'],
    description: 'Banking services and credit card offers'
  },
  {
    company: 'Bajaj Auto',
    interests: ['vehicles', 'automobiles', 'bikes'],
    description: 'Automobiles and vehicle updates'
  },
  {
    company: 'Flipkart',
    interests: ['shopping', 'electronics', 'ecommerce'],
    description: 'Online shopping and product offers'
  }
];

// ==============================
// Insert Sample Agents
// ==============================

async function seedAgents() {
  for (const agent of sampleAgents) {
    await Agent.updateOne(
      { company: agent.company },
      { $setOnInsert: agent },
      { upsert: true }
    );
  }

  console.log('Sample AI agents are ready');
}

// ==============================
// Normalize Tags and Interests
// ==============================

function normalizeTags(values) {
  if (!Array.isArray(values)) {
    return [];
  }

  return [...new Set(
    values
      .filter(value => typeof value === 'string')
      .map(value => value.trim().toLowerCase())
      .filter(Boolean)
  )];
}

// ==============================
// Automatic Agent Matching
// ==============================

// Rule-based keyword extraction using registered agent interests.
function inferPostMetadata(content, agents, suppliedTags, suppliedCategory) {
  const text = content.toLowerCase();
  const aliases = {
    payments: /\b(payments?|paying|paid)\b/,
    cashback: /\bcash\s?back\b/,
    banking: /\b(bank|banks|banking|credit cards?|debit cards?)\b/,
    cards: /\bcards?\b/,
    offers: /\b(offers?|discounts?|deals?|promotions?)\b/,
    shopping: /\b(shopping|shop|purchases?)\b/,
    ecommerce: /\b(e[- ]?commerce|online shopping)\b/,
    vehicles: /\b(vehicles?|cars?|bikes?|motorcycles?)\b/,
    automobiles: /\b(automobiles?|cars?|vehicles?)\b/,
    bikes: /\b(bikes?|motorcycles?)\b/,
    restaurants: /\brestaurants?\b/
  };
  const vocabulary = normalizeTags([
    ...Object.keys(aliases), ...agents.flatMap(agent => agent.interests || [])
  ]);
  const explicit = normalizeTags(suppliedTags).filter(tag => tag !== 'general');
  const inferred = vocabulary.filter(tag => {
    if (Object.prototype.hasOwnProperty.call(aliases, tag)) return aliases[tag].test(text);
    const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp('\\b' + escaped + '\\b', 'i').test(text);
  });
  const tags = explicit.length ? explicit : inferred;
  const category = typeof suppliedCategory === 'string' && suppliedCategory.trim() && suppliedCategory.trim().toLowerCase() !== 'general'
    ? suppliedCategory.trim()
    : tags.includes('banking') ? 'Banking'
    : tags.includes('payments') || tags.includes('upi') ? 'Payments'
    : tags.includes('offers') || tags.includes('cashback') ? 'Offers' : 'General';
  return { tags: tags.length ? tags : ['general'], category };
}

function calculateMatches(post, agents) {
  const postTags = normalizeTags(post.tags);

  if (postTags.length === 0) {
    return [];
  }

  return agents
    .filter(agent =>
      agent.company.trim().toLowerCase() !==
      post.company.trim().toLowerCase()
    )
    .map(agent => {
      const interests = normalizeTags(agent.interests);

      const matchedInterests = postTags.filter(
        tag => interests.includes(tag)
      );

      const matchPercentage = Math.round(
        (matchedInterests.length / postTags.length) * 100
      );

      return {
        agentId: agent._id,
        company: agent.company,
        description: agent.description,
        matchedInterests,
        matchPercentage
      };
    })
    .filter(match => match.matchPercentage > 0)
    .sort((a, b) =>
      b.matchPercentage - a.matchPercentage
    );
}

// ==============================
// Home API
// ==============================

app.get('/', (req, res) => {
  res.json({
    message: 'AgentConnect Backend is running successfully!'
  });
});

// ==============================
// Health Check API
// ==============================

app.get('/api/health', (req, res) => {
  const connected = mongoose.connection.readyState === 1;

  res.status(connected ? 200 : 503).json({
    status: connected ? 'success' : 'error',
    database: connected ? 'connected' : 'disconnected'
  });
});

// ==============================
// Get All Registered Agents
// ==============================

app.get('/api/agents', async (req, res) => {
  try {
    const agents = await Agent.find();

    res.json(agents);

  } catch (error) {
    console.error(error.message);

    res.status(500).json({
      message: 'Failed to fetch agents'
    });
  }
});

// ==============================
// Register a New AI Agent
// ==============================

app.post('/api/agents', async (req, res) => {
  try {
    const {
      company,
      interests,
      description
    } = req.body || {};

    if (
      typeof company !== 'string' ||
      !company.trim() ||
      !Array.isArray(interests) ||
      interests.length === 0 ||
      interests.some(
        interest =>
          typeof interest !== 'string' ||
          !interest.trim()
      )
    ) {
      return res.status(400).json({
        message: 'Company name and valid interests are required'
      });
    }

    const existingAgent = await Agent.findOne({
      company: company.trim()
    });

    if (existingAgent) {
      return res.status(409).json({
        message: 'This agent is already registered'
      });
    }

    const newAgent = await Agent.create({
      company: company.trim(),
      interests: normalizeTags(interests),
      description:
        typeof description === 'string'
          ? description.trim()
          : ''
    });

    try { await syncNotifications(); } catch (error) { console.error(error.message); }

    res.status(201).json({
      message: 'Agent registered successfully',
      agent: newAgent
    });

  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        message: 'This agent is already registered'
      });
    }

    console.error(error.message);

    res.status(500).json({
      message: 'Agent registration failed'
    });
  }
});

// ==============================
// Get All Posts with Matches
// ==============================

app.get('/api/posts', async (req, res) => {
  try {
    const posts = await Post.find()
      .sort({ createdAt: -1 })
      .lean();

    const agents = await Agent.find().lean();

    const postsWithMatches = posts.map(post => ({
      ...post,
      matches: calculateMatches(post, agents)
    }));

    res.json(postsWithMatches);

  } catch (error) {
    console.error(error.message);

    res.status(500).json({
      message: 'Failed to fetch posts'
    });
  }
});

// ==============================
// Create a New Post
// ==============================

app.post('/api/posts', async (req, res) => {
  try {
    const {
      company,
      content,
      category,
      tags
    } = req.body || {};

    if (
      typeof company !== 'string' ||
      !company.trim() ||
      typeof content !== 'string' ||
      !content.trim()
    ) {
      return res.status(400).json({
        message: 'Company name and post content are required'
      });
    }

    if (
      tags !== undefined &&
      (
        !Array.isArray(tags) ||
        tags.some(tag => typeof tag !== 'string')
      )
    ) {
      return res.status(400).json({
        message: 'Tags must be an array of strings'
      });
    }

    const agents = await Agent.find().lean();

    const metadata = inferPostMetadata(content, agents, tags, category);
    const newPost = await Post.create({
      company: company.trim(),
      content: content.trim(),

      category: metadata.category,
      tags: metadata.tags,

      likes: 0,
      comments: 0
    });

    const matches = calculateMatches(newPost, agents);
    // Keep a successfully saved post even if notification creation fails.
    let notificationWarning;
    try {
      await createNotifications(newPost, matches);
    } catch (error) {
      console.error('Notification creation failed:', error.message);
      notificationWarning = 'Post saved; notification sync will retry on restart';
    }


    res.status(201).json({
      message: 'Post published successfully',
      notificationWarning,
      post: {
        ...newPost.toObject(),
        matches
      },
      matches
    });

  } catch (error) {
    console.error(error.message);

    res.status(500).json({
      message: 'Failed to publish post'
    });
  }
});

// ==============================
// Get Matches for a Specific Post
// ==============================

app.get('/api/posts/:id/matches', async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        message: 'Invalid post ID'
      });
    }

    const post = await Post.findById(id);

    if (!post) {
      return res.status(404).json({
        message: 'Post not found'
      });
    }

    const agents = await Agent.find().lean();

    const matches = calculateMatches(post, agents);

    res.json({
      postId: post._id,
      company: post.company,
      totalMatches: matches.length,
      matches
    });

  } catch (error) {
    console.error(error.message);

    res.status(500).json({
      message: 'Failed to fetch matches'
    });
  }
});

// ==============================
// Network Statistics API
// ==============================

app.get('/api/stats', async (req, res) => {
  try {
    const agents = await Agent.find().lean();
    const posts = await Post.find().lean();

    let totalMatches = 0;
    let totalPercentage = 0;

    for (const post of posts) {
      const matches = calculateMatches(post, agents);

      totalMatches += matches.length;

      for (const match of matches) {
        totalPercentage += match.matchPercentage;
      }
    }

    const relevantMatches = totalMatches > 0
      ? Math.round(totalPercentage / totalMatches)
      : 0;

    res.json({
      registeredAgents: agents.length,
      totalPosts: posts.length,
      totalMatches,
      relevantMatches
    });

  } catch (error) {
    console.error(error.message);

    res.status(500).json({
      message: 'Failed to fetch network statistics'
    });
  }
});

// ==============================
// Connect MongoDB and Start Server
// ==============================

async function startServer() {
  try {
    if (!process.env.MONGO_URI) {
      throw new Error(
        'MONGO_URI is missing in the .env file'
      );
    }

    await mongoose.connect(process.env.MONGO_URI, {
      serverSelectionTimeoutMS: 5000
    });

    console.log('MongoDB connected successfully');

    await Agent.init();
    await Post.init();
    await Notification.init();

    await seedAgents();
    await syncNotifications();

    app.listen(PORT, '127.0.0.1', () => {
      console.log(
        `AgentConnect server running on http://localhost:${PORT}`
      );

      console.log('Automatic agent matching is enabled');
      console.log('Automatic notifications are enabled');
    });

  } catch (error) {
    console.error('Startup error:', error.message);
    process.exit(1);
  }
}

startServer();