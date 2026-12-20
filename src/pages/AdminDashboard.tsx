import { useEffect, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowsRotate, faDatabase, faGamepad, faSearch, faShareNodes, faUserGroup, faUsers } from '@fortawesome/free-solid-svg-icons';
import { Button } from '../components/Button';
import { useSEO } from '../hooks/useSEO';
import { getAdminStatistics, type AdminStatistics } from '../services/database';
import { getAdminDatabaseStats, type DatabaseStats } from '../services/thegamesdb';
import { logger } from '../services/logger';
import './AdminDashboard.css';

const ADMIN_FUNCTION_KEY = import.meta.env.VITE_ADMIN_FUNCTION_KEY || '';
const signupDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

function percent(count: number, total: number) {
  return `${(total ? count / total * 100 : 0).toFixed(1)}%`;
}

export function AdminDashboard() {
  const [stats, setStats] = useState<AdminStatistics | null>(null);
  const [database, setDatabase] = useState<DatabaseStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);

  useSEO({
    title: 'Admin Dashboard - My Switch Library',
    description: 'Admin dashboard with usage statistics and application insights',
    noindex: true,
  });

  useEffect(() => {
    let active = true;
    const loadStatistics = async () => {
      try {
        const report = await getAdminStatistics();
        if (!active) return;
        if (!report) {
          setFailed(true);
          return;
        }
        setStats(report);
        if (ADMIN_FUNCTION_KEY && navigator.onLine) {
          const backend = await getAdminDatabaseStats(ADMIN_FUNCTION_KEY);
          if (active) setDatabase(backend);
        }
      } catch (error) {
        logger.error('AdminDashboard: Error loading statistics', error);
        if (active) setFailed(true);
      } finally {
        if (active) setLoading(false);
      }
    };
    loadStatistics();
    return () => { active = false; };
  }, [revision]);

  const refresh = () => {
    if (!navigator.onLine || loading) return;
    setLoading(true);
    setFailed(false);
    setRevision(previous => previous + 1);
  };

  return (
    <div className="admin-dashboard">
      <header className="admin-heading">
        <div>
          <p className="eyebrow">Usage &amp; activity</p>
          <h1>Admin dashboard</h1>
        </div>
        <Button variant="secondary" onClick={refresh} loading={loading}
          icon={<FontAwesomeIcon icon={faArrowsRotate} />}>
          {failed ? 'Try again' : 'Refresh'}
        </Button>
      </header>
      {loading && <p role="status">Loading statistics…</p>}
      {failed && (
        <p role="alert">
          Couldn’t load the latest statistics. Check your connection and Supabase configuration, then try again.
          {stats && ' Previously loaded data is still shown.'}
        </p>
      )}
      {stats && (
        <>
          <dl className="admin-totals" aria-label="All-time totals">
            {[
              { label: 'Total users', count: stats.totalUsers, icon: faUsers },
              { label: 'Games in libraries', count: stats.totalGames, icon: faGamepad },
              { label: 'Active sharers', count: stats.activeSharers, icon: faShareNodes },
              { label: 'Total follows', count: stats.totalFollows, icon: faUserGroup },
              { label: 'API searches', count: stats.apiUsageCount, icon: faSearch },
            ].map(({ label, count, icon }) => (
              <div key={label}>
                <dt><FontAwesomeIcon icon={icon} aria-hidden="true" /> {label}</dt>
                <dd>{count.toLocaleString()}</dd>
              </div>
            ))}
          </dl>
          <div className="admin-grid">
            <Growth stats={stats} />
            <Signups days={stats.signupsPerDay} />
            <section className="admin-panel">
              <h2>Top games</h2>
              {stats.topGames.length ? (
                <table className="admin-top-games" aria-label="Top games by collection count">
                  <thead>
                    <tr>
                      <th scope="col">Rank</th>
                      <th scope="col">Game</th>
                      <th scope="col">Collections</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.topGames.map(({ title, count }, index) => (
                      <tr key={title}>
                        <td>{index + 1}</td>
                        <th scope="row">{title}</th>
                        <td>{count.toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : <p>No games collected yet.</p>}
            </section>
            <section className="admin-panel">
              <h2>Games in libraries</h2>
              <Breakdown title="By platform" total={stats.totalGames}
                groups={stats.gamesByPlatform.map(item => ({ label: item.platform, count: item.count }))} />
              <Breakdown title="By format" total={stats.totalGames}
                groups={stats.gamesByFormat.map(item => ({ label: item.format, count: item.count }))} />
            </section>
          </div>
          <section className="admin-panel">
            <h2><FontAwesomeIcon icon={faDatabase} aria-hidden="true" /> Game database</h2>
            {database ? <DatabaseReport database={database} /> : !ADMIN_FUNCTION_KEY ? (
              <p>Backend statistics are unavailable. Configure <code>VITE_ADMIN_FUNCTION_KEY</code> to enable them.</p>
            ) : !loading && (
              <p role="alert">Couldn’t load database statistics. Refresh to try again.</p>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function Growth({ stats }: { stats: AdminStatistics }) {
  const periods = [
    { label: 'Last 7 days', data: stats.weeklyStats },
    { label: 'Last 30 days', data: stats.monthlyStats },
  ].filter(period => period.data);
  const metrics = [
    { key: 'newUsers', label: 'New users', total: stats.totalUsers },
    { key: 'newGames', label: 'Games added', total: stats.totalGames },
    { key: 'newFollows', label: 'New follows', total: stats.totalFollows },
    { key: 'apiSearches', label: 'API searches', total: undefined },
  ] as const;

  return (
    <section className="admin-panel">
      <h2>Growth</h2>
      {periods.length ? (
        <table aria-label="Growth by period">
          <thead>
            <tr>
              <th scope="col">Activity</th>
              {periods.map(period => <th key={period.label} scope="col">{period.label}</th>)}
            </tr>
          </thead>
          <tbody>
            {metrics.map(({ key, label, total }) => (
              <tr key={key}>
                <th scope="row">{label}</th>
                {periods.map(period => {
                  const count = period.data?.[key] ?? 0;
                  return (
                    <td key={period.label}>
                      +{count.toLocaleString()}
                      {total !== undefined && <small>{percent(count, total)} of total</small>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      ) : <p>No growth data available.</p>}
    </section>
  );
}

function Signups({ days }: { days: AdminStatistics['signupsPerDay'] }) {
  const total = days.reduce((sum, day) => sum + day.count, 0);
  const peak = Math.max(0, ...days.map(day => day.count));
  return (
    <section className="admin-panel">
      <h2>Signups · last 30 days</h2>
      {days.length ? (
        <>
          <dl className="admin-summary">
            <div><dt>Total</dt><dd>{total.toLocaleString()}</dd></div>
            <div><dt>Peak day</dt><dd>{peak.toLocaleString()}</dd></div>
            <div><dt>Per active day</dt><dd>{(total / days.length).toFixed(1)}</dd></div>
          </dl>
          <div className="admin-bars" aria-hidden="true">
            {days.map(day => (
              <span key={day.date} style={{ height: percent(day.count, peak) }} />
            ))}
          </div>
          <div className="admin-axis" aria-hidden="true">
            <span>{signupDate.format(new Date(days[0].date))}</span>
            {days.length > 1 && <span>{signupDate.format(new Date(days[days.length - 1].date))}</span>}
          </div>
          <details>
            <summary>Daily counts ({days.length} active {days.length === 1 ? 'day' : 'days'})</summary>
            <dl className="admin-days">
              {days.map(day => (
                <div key={day.date}>
                  <dt>{signupDate.format(new Date(day.date))}</dt>
                  <dd>{day.count.toLocaleString()}</dd>
                </div>
              ))}
            </dl>
          </details>
        </>
      ) : <p>No signups in this period.</p>}
    </section>
  );
}

interface BreakdownProps {
  title: string;
  total: number;
  groups: Array<{ label: string; count: number }>;
}

function Breakdown({ title, total, groups }: BreakdownProps) {
  return (
    <div className="admin-breakdown">
      <h3>{title}</h3>
      {groups.length ? (
        <dl>
          {groups.map(({ label, count }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{count.toLocaleString()} <span>({percent(count, total)})</span></dd>
              <dd className="admin-meter" aria-hidden="true">
                <span style={{ width: percent(count, total) }} />
              </dd>
            </div>
          ))}
        </dl>
      ) : <p>No games recorded.</p>}
    </div>
  );
}

function DatabaseReport({ database }: { database: DatabaseStats }) {
  const metrics = [
    { label: 'Total games', value: database.totalGames },
    { label: 'Nintendo Switch', value: database.switchGames, share: 'of total' },
    { label: 'Nintendo Switch 2', value: database.switch2Games, share: 'of total' },
    { label: 'Genres', value: database.totalGenres },
    { label: 'Developers', value: database.totalDevelopers },
    { label: 'Publishers', value: database.totalPublishers },
    { label: 'Games with box art', value: database.gamesWithBoxart, share: 'coverage' },
    { label: 'Games with overview', value: database.gamesWithOverview, share: 'coverage' },
    { label: 'Co-op games', value: database.gamesWithCoop, share: 'of total' },
  ];
  return (
    <>
      <p>Azure SQL · cached for five minutes</p>
      <dl className="admin-summary">
        {database.lastSyncTime && (
          <div>
            <dt>Last sync</dt>
            <dd>{new Date(database.lastSyncTime).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</dd>
          </div>
        )}
        {database.syncType && <div><dt>Sync type</dt><dd>{database.syncType}</dd></div>}
        {database.gamesSynced != null && <div><dt>Games synced</dt><dd>{database.gamesSynced.toLocaleString()}</dd></div>}
      </dl>
      <dl className="admin-database">
        {metrics.map(({ label, value, share }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              {value.toLocaleString()}
              {share && <small>{percent(value, database.totalGames)} {share}</small>}
            </dd>
          </div>
        ))}
        <div><dt>Average rating</dt><dd>{database.averageRating.toFixed(2)}</dd></div>
      </dl>
    </>
  );
}
