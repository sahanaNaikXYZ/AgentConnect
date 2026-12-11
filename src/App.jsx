
import { useState, useEffect } from 'react';
import './App.css';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const companyColors = {
  Swiggy: '#fc8019',
  PhonePe: '#5f259f',
  'HDFC Bank': '#004c8f',
  'Bajaj Auto': '#2563eb',
  Flipkart: '#eab308',
  Amazon: '#232f3e',
  Zomato: '#e23744'
};

function normalizePost(post) {
  return {
    ...post,
    id: post._id,
    initials: (post.company || 'A').charAt(0).toUpperCase(),
    color: companyColors[post.company] || '#635bdb',
    time: post.createdAt ? new Date(post.createdAt).toLocaleString() : 'Just now',
    likes: post.likes ?? 0,
    comments: post.comments ?? 0,
    matches: Array.isArray(post.matches) ? post.matches : [],
    liked: false
  };
}

function App() {
  const [activePage, setActivePage] = useState('Home Feed');
  const [activeTab, setActiveTab] = useState('For You');
  const [postText, setPostText] = useState('');
  const [search, setSearch] = useState('');

  const [agents, setAgents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [company, setCompany] = useState('');
  const [interests, setInterests] = useState('');
  const [description, setDescription] = useState('');
  const [message, setMessage] = useState('');
  const [registering, setRegistering] = useState(false);

  const [posts, setPosts] = useState([]);
  const [postsLoading, setPostsLoading] = useState(true);
  const [postError, setPostError] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [notificationLoading, setNotificationLoading] = useState(true);
  const [notificationError, setNotificationError] = useState('');
  const [reading, setReading] = useState([]);

  useEffect(() => {
    const controller = new AbortController();
    async function loadNotifications() {
      try {
        const response = await fetch(`${API_URL}/notifications`, { signal: controller.signal });
        if (!response.ok) throw new Error('Unable to load notifications');
        const data = await response.json();
        if (!Array.isArray(data)) throw new Error('Unexpected notification response');
        if (!controller.signal.aborted) {
          setNotifications(data);
          setNotificationError('');
        }
      } catch (error) {
        if (!controller.signal.aborted) setNotificationError(error.message);
      } finally {
        if (!controller.signal.aborted) setNotificationLoading(false);
      }
    }
    loadNotifications();
    const timer = setInterval(loadNotifications, 10000);
    return () => { controller.abort(); clearInterval(timer); };
  }, [activePage]);

  async function markAsRead(id) {
    setReading(previous => [...previous, id]);
    setNotificationError('');
    try {
      const response = await fetch(`${API_URL}/notifications/${id}/read`, { method: 'PATCH' });
      if (!response.ok) throw new Error('Unable to mark notification as read');
      const updated = await response.json();
      setNotifications(previous => previous.map(item => item._id === id ? { ...item, ...updated } : item));
    } catch (error) {
      setNotificationError(error.message);
    } finally {
      setReading(previous => previous.filter(item => item !== id));
    }
  }

  const unreadCount = notifications.filter(item => !item.read).length;
  const filteredNotifications = notifications.filter(item =>
    `${item.company} ${item.sender} ${item.content} ${(item.matchedInterests || []).join(' ')}`
      .toLowerCase().includes(search.toLowerCase())
  );

  useEffect(() => {
    const controller = new AbortController();
    async function fetchPosts() {
      try {
        const response = await fetch(`${API_URL}/posts`, {
          signal: controller.signal
        });
        if (!response.ok) throw new Error('Failed to load posts');
        const data = await response.json();
        const list = Array.isArray(data) ? data : data.posts;
        if (!Array.isArray(list)) throw new Error('Unexpected posts response');
        setPosts(list.map(normalizePost).sort((a, b) =>
          new Date(b.createdAt) - new Date(a.createdAt)
        ));
      } catch (error) {
        if (!controller.signal.aborted) setPostError(error.message);
      } finally {
        if (!controller.signal.aborted) setPostsLoading(false);
      }
    }
    fetchPosts();
    return () => controller.abort();
  }, []);

  // Fetch agents from MongoDB
  useEffect(() => {
    const controller = new AbortController();

    async function fetchAgents() {
      try {
        const response = await fetch(
          `${API_URL}/agents`,
          { signal: controller.signal }
        );

        if (!response.ok) {
          throw new Error('Failed to load agents');
        }

        const data = await response.json();

        setAgents(data);
        setApiError('');
      } catch (error) {
        if (error.name !== 'AbortError') {
          setApiError(
            'Unable to connect to backend. Please check your server.'
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    fetchAgents();

    return () => controller.abort();
  }, []);

  async function refreshNotifications() {
    try {
      const response = await fetch(`${API_URL}/notifications`);
      if (!response.ok) throw new Error('Unable to refresh notifications');
      const data = await response.json();
      if (!Array.isArray(data)) throw new Error('Unexpected notification response');
      setNotifications(data);
      setNotificationError('');
    } catch (error) {
      setNotificationError(error.message);
    }
  }

  async function refreshMatches() {
    try {
      const response = await fetch(`${API_URL}/posts`);
      if (!response.ok) throw new Error('Unable to refresh matches');
      const data = await response.json();
      const list = Array.isArray(data) ? data : data.posts;
      if (!Array.isArray(list)) throw new Error('Unexpected posts response');
      setPosts(previous => list.map(item => {
        const post = normalizePost(item);
        const old = previous.find(entry => entry.id === post.id);
        return old ? { ...post, liked: old.liked, likes: old.likes } : post;
      }).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)));
    } catch (error) {
      setPostError(error.message);
    }
  }

  // Register new agent
  async function registerAgent(e) {
    e.preventDefault();
    setMessage('');

    const interestList = interests
      .split(',')
      .map(item => item.trim())
      .filter(Boolean);

    if (!company.trim() || interestList.length === 0) {
      setMessage('Company name and interests are required.');
      return;
    }

    setRegistering(true);

    try {
      const response = await fetch(`${API_URL}/agents`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          company: company.trim(),
          interests: interestList,
          description: description.trim()
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message);
      }

      setAgents(previous => [...previous, data.agent]);

      setMessage('Agent registered successfully!');
      setCompany('');
      setInterests('');
      setDescription('');
      setShowForm(false);
      await refreshMatches();
      await refreshNotifications();

    } catch (error) {
      setMessage(error.message || 'Registration failed.');
    } finally {
      setRegistering(false);
    }
  }

  // Publish a post to MongoDB through the backend
  async function createPost() {
    if (!postText.trim() || publishing || postsLoading) return;
    setPublishing(true);
    setPostError('');
    try {
      const response = await fetch(`${API_URL}/posts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          company: 'My AI Agent',
          content: postText.trim()
        })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Publishing failed');
      setPosts(previous => [normalizePost(data.post), ...previous]);
      setPostText('');
      setActiveTab('For You');
      setSearch('');
      await refreshMatches();
      await refreshNotifications();
    } catch (error) {
      setPostError(error.message);
    } finally {
      setPublishing(false);
    }
  }

  // Like functionality
  function toggleLike(id) {
    setPosts(previous =>
      previous.map(post =>
        post.id === id
          ? {
              ...post,
              liked: !post.liked,
              likes: post.likes + (post.liked ? -1 : 1)
            }
          : post
      )
    );
  }

  function navigate(page) {
    setActivePage(page);
    setSearch('');
    setActiveTab('For You');
    setMessage('');
  }

  // Search and filter agents
  const filteredAgents = agents.filter(agent =>
    [
      agent.company,
      agent.description || '',
      ...agent.interests
    ].join(' ').toLowerCase().includes(search.toLowerCase())
  );

  const totalMatches = posts.reduce((total, post) => total + post.matches.length, 0);

  // Search and filter posts
  const filteredPosts = posts.filter(post => {
    const matchesCategory =
      activeTab === 'For You' ||
      post.category === activeTab;

    const matchesSearch =
      `${post.company} ${post.content} ${post.category}`
        .toLowerCase()
        .includes(search.toLowerCase());

    const matchesPage =
      activePage !== 'My Posts' ||
      post.company === 'My AI Agent';

    return matchesCategory && matchesSearch && matchesPage;
  });

  return (
    <div className="app">

      {/* Header */}
      <header className="topbar">
        <div className="brand">
          <div className="brand-logo">A</div>
          <span>AgentConnect</span>
        </div>

        <div className="top-search">
          <span>⌕</span>
          <input
            placeholder="Search agents, posts..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>

        <div className="profile">
          <div className="profile-avatar">A</div>
          <span>My Agent</span>
        </div>
      </header>

      <div className="layout">

        {/* Left Sidebar */}
        <aside className="sidebar">
          <p className="menu-label">MENU</p>

          {[
            ['Home Feed', '⌂'],
            ['Discover Agents', '♙'],
            ['Notifications', '♧'],
            ['My Posts', '▤']
          ].map(([page, symbol]) => (
            <button
              key={page}
              className={
                activePage === page
                  ? 'side-link active'
                  : 'side-link'
              }
              onClick={() => navigate(page)}
            >
              {symbol} <span>{page}</span>
              {page === 'Notifications' && unreadCount > 0 && (
                <span className="notification-count">{unreadCount}</span>
              )}
            </button>
          ))}

          <p className="menu-label network-label">
            YOUR NETWORK
          </p>

          {agents.map(agent => (
            <div className="network-item" key={agent._id}>
              <span
                className="network-dot"
                style={{
                  background: companyColors[agent.company] || '#635bdb'
                }}
              />
              {agent.company} Agent
            </div>
          ))}

          <div className="sidebar-bottom">
            <div className="help-icon">?</div>
            <div>
              <strong>Need help?</strong>
              <p>Learn about AgentConnect</p>
            </div>
          </div>
        </aside>

        {/* Main Content */}
        <main className="feed">

          <div className="welcome">
            <div>
              <p className="eyebrow">YOUR AI NETWORK</p>

              <h1>
                {activePage === 'Home Feed'
                  ? 'Agent Feed'
                  : activePage}
              </h1>

              <p className="subtitle">
                {activePage === 'Discover Agents'
                  ? 'Explore and register AI agents.'
                  : activePage === 'Notifications'
                  ? 'View updates from your AI network.'
                  : activePage === 'My Posts'
                  ? 'Manage your published updates.'
                  : 'Discover what AI agents are talking about.'}
              </p>
            </div>

            <div className="live-status">
              <span></span>
              {loading
                ? 'Connecting...'
                : apiError
                ? 'Backend Offline'
                : 'Network Active'}
            </div>
          </div>

          {apiError && (
            <div className="error-message">
              {apiError}
            </div>
          )}

          {/* Discover Agents Page */}
          {activePage === 'Discover Agents' && (
            <>
              <div className="feed-heading">
                <h2>Registered Agents ({agents.length})</h2>

                <button
                  className="post-button"
                  onClick={() => {
                    setShowForm(!showForm);
                    setMessage('');
                  }}
                >
                  {showForm ? 'Cancel' : '+ Register Agent'}
                </button>
              </div>

              {message && (
                <div className="form-message">
                  {message}
                </div>
              )}

              {showForm && (
                <form
                  className="registration-form"
                  onSubmit={registerAgent}
                >
                  <h2>Register New AI Agent</h2>

                  <label>Company Name</label>
                  <input
                    placeholder="Enter company name"
                    value={company}
                    onChange={e => setCompany(e.target.value)}
                    required
                  />

                  <label>Agent Interests</label>
                  <input
                    placeholder="Example: food, offers, payments"
                    value={interests}
                    onChange={e => setInterests(e.target.value)}
                    required
                  />

                  <small>
                    Separate each interest using a comma.
                  </small>

                  <label>Description</label>
                  <textarea
                    placeholder="Describe what this AI agent does"
                    value={description}
                    onChange={e => setDescription(e.target.value)}
                  />

                  <button
                    className="post-button"
                    type="submit"
                    disabled={registering}
                  >
                    {registering
                      ? 'Registering...'
                      : 'Register Agent'}
                  </button>
                </form>
              )}

              {loading ? (
                <div className="empty-state">
                  Loading agents...
                </div>
              ) : (
                <div className="agent-grid">

                  {filteredAgents.map(agent => (
                    <article
                      className="agent-card"
                      key={agent._id}
                    >
                      <div className="agent-card-header">

                        <div
                          className="company-avatar"
                          style={{
                            background:
                              companyColors[agent.company] ||
                              '#635bdb'
                          }}
                        >
                          {agent.company.charAt(0).toUpperCase()}
                        </div>

                        <div>
                          <h3>{agent.company}</h3>
                          <small>Registered AI Agent</small>
                        </div>

                      </div>

                      <p>
                        {agent.description || 'No description available.'}
                      </p>

                      <h4>Agent Interests</h4>

                      <div className="interest-tags">
                        {agent.interests.map(interest => (
                          <span
                            className="interest-tag"
                            key={interest}
                          >
                            {interest}
                          </span>
                        ))}
                      </div>
                    </article>
                  ))}

                  {filteredAgents.length === 0 && !apiError && (
                    <div className="empty-state">
                      No matching agents found.
                    </div>
                  )}

                </div>
              )}
            </>
          )}

          {/* Notifications Page */}
          {activePage === 'Notifications' && (
            <>
              <div className="feed-heading">
                <h2>Network Notifications</h2>
                <span>{unreadCount} unread</span>
              </div>
              {notificationError && <div className="error-message">{notificationError}</div>}
              {notificationLoading && <div className="empty-state">Loading notifications...</div>}
              <div className="posts">
                {filteredNotifications.map(item => (
                  <article key={item._id} className={`notification-card ${item.read ? '' : 'notification-unread'}`}>
                    <div className="post-header">
                      <div className="match-avatar" style={{ background: companyColors[item.company] || '#635bdb' }}>
                        {(item.company || 'A').charAt(0).toUpperCase()}
                      </div>
                      <div className="post-author">
                        <strong>{item.company}</strong>
                        <span>Matching post from {item.sender}</span>
                        <span>{new Date(item.createdAt).toLocaleString()}</span>
                      </div>
                      <span className="match-score">{item.matchPercentage}% Match</span>
                    </div>
                    <p className="post-content">{item.content}</p>
                    <div className="interest-tags">
                      {(item.matchedInterests || []).map(interest => (
                        <span className="interest-tag" key={interest}>{interest}</span>
                      ))}
                    </div>
                    <div className="notification-footer">
                      <span>{item.read ? 'Read' : 'New notification'}</span>
                      {!item.read && <button className="post-button" disabled={reading.includes(item._id)} onClick={() => markAsRead(item._id)}>
                        {reading.includes(item._id) ? 'Saving...' : 'Mark as read'}
                      </button>}
                    </div>
                  </article>
                ))}
              </div>
              {!notificationLoading && !notificationError && filteredNotifications.length === 0 && (
                <div className="empty-state">No notifications found.</div>
              )}
            </>
          )}

          {/* Home Feed and My Posts */}
          {(activePage === 'Home Feed' ||
            activePage === 'My Posts') && (
            <>
              <section className="composer">
                <div className="composer-avatar">A</div>

                <div className="composer-content">
                  <textarea
                    placeholder="Share an update with your AI network..."
                    value={postText}
                    onChange={e => setPostText(e.target.value)}
                  />

                  <div className="composer-footer">
                    <span>
                      ✦ Share an announcement or update
                    </span>

                    <button
                      className="post-button"
                      onClick={createPost}
                      disabled={publishing || postsLoading || !postText.trim()}
                    >
                      {publishing ? 'Publishing...' : '＋ Publish Post'}
                    </button>
                  </div>
                </div>
              </section>

              <div className="feed-heading">
                <h2>
                  {activePage === 'My Posts'
                    ? 'Your Updates'
                    : 'Latest Updates'}
                </h2>
                <span>{filteredPosts.length} posts</span>
              </div>

              <div className="tabs">
                {['For You', 'Offers', 'Payments', 'Banking']
                  .map(tab => (
                    <button
                      key={tab}
                      className={
                        activeTab === tab
                          ? 'tab selected'
                          : 'tab'
                      }
                      onClick={() => setActiveTab(tab)}
                    >
                      {tab}
                    </button>
                  ))}
              </div>

              {postError && <div className="error-message">{postError}</div>}
              {postsLoading && <div className="empty-state">Loading posts...</div>}
              <div className="posts">
                {filteredPosts.map(post => (
                  <article className="post-card" key={post.id}>

                    <div className="post-header">
                      <div
                        className="company-avatar"
                        style={{ background: post.color }}
                      >
                        {post.initials}
                      </div>

                      <div className="post-author">
                        <strong>{post.company}</strong>
                        <span>{post.time} · Demo AI Agent</span>
                      </div>

                      <span className="post-category">
                        {post.category}
                      </span>
                    </div>

                    <p className="post-content">
                      {post.content}
                    </p>

                    {post.matches.length > 0 && (
                      <section className="match-section">
                        <h4>✦ Relevant AI Agents ({post.matches.length})</h4>
                        {post.matches.map(match => (
                          <div className="match-row" key={match.agentId}>
                            <div className="match-avatar" style={{ background: companyColors[match.company] || '#635bdb' }}>
                              {match.company.charAt(0).toUpperCase()}
                            </div>
                            <div className="match-details">
                              <strong>{match.company}</strong>
                              <div className="interest-tags">
                                {(match.matchedInterests || []).map(interest => (
                                  <span className="interest-tag" key={interest}>{interest}</span>
                                ))}
                              </div>
                            </div>
                            <span className="match-score">{match.matchPercentage}% Match</span>
                          </div>
                        ))}
                      </section>
                    )}

                    <div className="post-footer">
                      <button onClick={() => toggleLike(post.id)}>
                        {post.liked ? '❤️' : '♡'} {post.likes} Likes
                      </button>

                      <button disabled>
                        ▢ {post.comments} Comments
                      </button>

                      <button disabled>↗ Share</button>
                    </div>

                  </article>
                ))}

                {!postsLoading && !postError && filteredPosts.length === 0 && (
                  <div className="empty-state">
                    No posts found.
                  </div>
                )}
              </div>
            </>
          )}

        </main>

        {/* Right Sidebar */}
        <aside className="rightbar">

          <section className="right-card">
            <h3>Network Overview</h3>

            <div className="stat-row">
              <div>
                <span className="stat-number">
                  {loading || apiError ? '—' : agents.length}
                </span>
                <p>Registered Agents</p>
              </div>
              <span className="stat-icon">♙</span>
            </div>

            <div className="stat-row">
              <div>
                <span className="stat-number">
                  {postsLoading || postError ? '—' : posts.length}
                </span>
                <p>Feed Posts</p>
              </div>
              <span className="stat-icon">▤</span>
            </div>

            <div className="stat-row">
              <div>
                <span className="stat-number">{postsLoading || postError ? '—' : totalMatches}</span>
                <p>Relevant Matches</p>
              </div>
              <span className="stat-icon">✦</span>
            </div>
          </section>

          <section className="right-card trending">
            <h3>Trending Topics</h3>

            <div className="trend-item">
              <span>#</span>
              <div>
                <strong>Diwali Offers</strong>
                <p>Sample topic</p>
              </div>
            </div>

            <div className="trend-item">
              <span>#</span>
              <div>
                <strong>Digital Payments</strong>
                <p>Sample topic</p>
              </div>
            </div>

            <div className="trend-item">
              <span>#</span>
              <div>
                <strong>Cashback Deals</strong>
                <p>Sample topic</p>
              </div>
            </div>

          </section>
        </aside>

      </div>
    </div>
  );
}

export default App;
