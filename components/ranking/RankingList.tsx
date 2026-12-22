'use client';

import { useEffect, useState, useCallback } from 'react';
import { GameRecord } from '@/types/game';
import { logger } from '@/lib/logger';
import { apiClient, readError } from '@/lib/api-client';
import { formatRecordDate } from '@/lib/utils';
import { useSession } from '@/hooks/useSession';
import { useGameContext } from '@/contexts/GameContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { RefreshCw } from 'lucide-react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

/** 프로필 그림. 주소가 없거나 받지 못하면 이름 첫 글자 */
function Avatar({ url, nickname }: { url?: string; nickname: string }) {
  const [failedUrl, setFailedUrl] = useState<string>();

  if (!url || url === failedUrl) {
    return (
      <div
        aria-hidden="true"
        className="w-8 h-8 rounded-full bg-muted flex-shrink-0 flex items-center justify-center text-xs font-semibold text-muted-foreground"
      >
        {nickname.charAt(0).toUpperCase()}
      </div>
    );
  }

  return (
    <img
      // 하이드레이션 전에 난 오류는 onError로 오지 않아 연결될 때 한 번 더 확인
      ref={(img) => {
        if (img?.complete && img.naturalWidth === 0) setFailedUrl(url);
      }}
      src={url}
      alt=""
      className="w-8 h-8 rounded-full flex-shrink-0"
      onError={() => setFailedUrl(url)}
    />
  );
}

// 금 / 은 / 동. 1위와 3위가 같은 색이면 등수 구분이 사라진다.
const MEDALS = {
  1: { color: 'text-amber-500 dark:text-amber-300', bg: 'bg-amber-500/10', border: 'border-amber-500/70' },
  2: { color: 'text-slate-500 dark:text-slate-300', bg: 'bg-slate-500/10', border: 'border-slate-400/70' },
  3: { color: 'text-orange-700 dark:text-orange-400', bg: 'bg-orange-700/10', border: 'border-orange-700/60' },
} as const;

export function RankingList({ initialRecords }: { initialRecords: GameRecord[] }) {
  const { ranking, setRanking } = useGameContext();
  const { user } = useSession();
  const isAdmin = user?.isAdmin ?? false;
  const records = ranking ?? initialRecords;

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshNotice, setRefreshNotice] = useState<string | null>(null);
  const [editingRecord, setEditingRecord] = useState<GameRecord | null>(null);
  const [editScore, setEditScore] = useState<string>('');
  const [editNickname, setEditNickname] = useState<string>('');
  const [editError, setEditError] = useState<string | null>(null);
  const [updating, setUpdating] = useState(false);

  const fetchRanking = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const response = await apiClient.get('/api/ranking');
      if (!response.ok) throw new Error(`${response.status}`);
      setRanking(await response.json());
    } catch (error) {
      logger.error('랭킹 조회 실패:', error);
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [setRanking]);

  // 서버가 첫 화면에서 순위를 읽지 못하면 빈 목록이 전달됨
  useEffect(() => {
    if (initialRecords.length === 0) fetchRanking();
  }, [initialRecords.length, fetchRanking]);

  // 저장된 닉네임과 아바타를 Discord의 현재 값으로 교체
  const handleAdminRefresh = async () => {
    setRefreshing(true);
    setRefreshNotice(null);
    try {
      const response = await apiClient.post('/api/ranking/refresh', undefined, { timeout: 60_000, retries: 0 });
      if (!response.ok) {
        setRefreshNotice(await readError(response, '랭킹을 새로고침하지 못했습니다.'));
        return;
      }
      const { failed, ranking } = await response.json();
      setRanking(ranking);
      if (failed > 0) setRefreshNotice(`${failed}명은 Discord에서 정보를 가져오지 못했습니다.`);
    } catch (error) {
      logger.error('랭킹 새로고침 오류:', error);
      setRefreshNotice('서버에 연결하지 못했습니다.');
    } finally {
      setRefreshing(false);
    }
  };

  const handleRowClick = (record: GameRecord) => {
    if (!isAdmin || !record.discordId) return;
    setEditingRecord(record);
    setEditScore(record.score.toString());
    setEditNickname(record.nickname);
    setEditError(null);
  };

  const handleCloseEditDialog = useCallback(() => setEditingRecord(null), []);

  const handleUpdateRecord = async () => {
    if (!editingRecord?.discordId) return;

    const score = Number(editScore);
    if (!editNickname.trim()) {
      setEditError('닉네임을 입력해주세요.');
      return;
    }
    if (editScore.trim() === '' || !Number.isInteger(score) || score < 0) {
      setEditError('점수는 0 이상의 정수로 입력해주세요.');
      return;
    }

    setUpdating(true);
    setEditError(null);
    try {
      const response = await apiClient.post('/api/ranking/update-score', {
        discordId: editingRecord.discordId,
        score,
        nickname: editNickname.trim(),
      });
      if (!response.ok) {
        setEditError(await readError(response, '기록을 수정하지 못했습니다.'));
        return;
      }
      setRanking((await response.json()).ranking);
      setEditingRecord(null);
    } catch (error) {
      logger.error('기록 업데이트 오류:', error);
      setEditError('서버에 연결하지 못했습니다.');
    } finally {
      setUpdating(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg sm:text-xl font-semibold text-foreground">랭킹</h3>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <div className="h-2 w-2 rounded-full bg-primary animate-pulse" />
            불러오는 중
          </div>
        </div>
        <div className="rounded-xl border border-border/60 bg-card p-4 space-y-3">
          {[...Array(5)].map((_, idx) => (
            <div
              key={idx}
              className="h-12 rounded-lg bg-muted animate-pulse"
            />
          ))}
        </div>
      </div>
    );
  }

  if (error && !ranking) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg sm:text-xl font-semibold text-foreground">랭킹</h3>
          <button
            onClick={fetchRanking}
            className="text-xs text-primary font-semibold hover:underline transition-colors"
          >
            다시 시도
          </button>
        </div>
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive flex items-center gap-2">
          <div className="h-1.5 w-1.5 rounded-full bg-destructive" />
          <span>
            랭킹을 불러오는 데 실패했습니다.
            <br />
            잠시 후 다시 시도해주세요.
          </span>
        </div>
      </div>
    );
  }

  if (records.length === 0) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg sm:text-xl font-semibold text-foreground">랭킹</h3>
          <span className="text-xs font-medium text-muted-foreground bg-secondary/70 px-3 py-1 rounded-full">
            기록 없음
          </span>
        </div>
        <div className="rounded-xl border border-dashed border-border/60 bg-card px-6 py-10 text-center space-y-2">
          <img src="/wilson/number_1.png" alt="" aria-hidden="true" className="mx-auto mb-2 h-12 w-12 rounded-full" />
          <p className="text-base font-medium text-foreground">아직 기록이 없습니다.</p>
          <p className="text-sm text-muted-foreground">첫 기록을 남겨보세요.</p>
        </div>
      </div>
    );
  }

  // date는 KST로 변환된 ISO라 UTC getter가 곧 KST 시각이다.
  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const month = date.getUTCMonth() + 1;
    const day = date.getUTCDate();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${month}월 ${day}일 ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`;
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg sm:text-xl font-semibold text-foreground">랭킹</h3>
        <div className="flex items-center gap-2">
          {isAdmin && (
            <Button
              onClick={handleAdminRefresh}
              disabled={refreshing || loading}
              variant="outline"
              size="sm"
              className="h-8 w-8 p-0"
              title={refreshing ? '새로고침 중' : '새로고침'}
              aria-label="닉네임과 아바타 새로고침"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            </Button>
          )}
          <span className="text-xs font-medium text-muted-foreground bg-secondary/70 px-3 py-1 rounded-full">
            상위 {records.length}명
          </span>
        </div>
      </div>
      {refreshNotice && (
        <p role="alert" className="text-sm text-destructive">
          {refreshNotice}
        </p>
      )}
      <div className="rounded-xl border border-border/60 bg-card p-2 overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="border-b border-border/60 hover:bg-transparent">
                <TableHead className="w-14 text-center whitespace-nowrap text-xs font-semibold text-muted-foreground">순위</TableHead>
                <TableHead className="text-xs font-semibold text-muted-foreground">플레이어</TableHead>
                <TableHead className="text-right whitespace-nowrap text-xs font-semibold text-muted-foreground">점수</TableHead>
                <TableHead className="text-right hidden sm:table-cell text-xs font-semibold text-muted-foreground">시간</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {records.map((record: GameRecord, index: number) => {
                const rank = index + 1;
                const config = MEDALS[rank as 1 | 2 | 3];
                const isTied =
                  records[index - 1]?.score === record.score ||
                  records[index + 1]?.score === record.score;
                const editable = Boolean(isAdmin && record.discordId);

                return (
                  <TableRow
                    key={`${record.nickname}-${record.date}`}
                    className={`transition-colors ${
                      editable
                        ? 'cursor-pointer hover:bg-primary/10 active:bg-primary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset'
                        : 'hover:bg-secondary/40'
                    } ${config ? `${config.bg} border-l-4 ${config.border}` : ''}`}
                    onClick={() => handleRowClick(record)}
                    onKeyDown={(event) => {
                      if (!editable) return;
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        handleRowClick(record);
                      }
                    }}
                    tabIndex={editable ? 0 : undefined}
                    role={editable ? 'button' : undefined}
                    aria-label={editable ? `${record.nickname} 기록 수정` : undefined}
                  >
                    <TableCell className={`text-center text-sm font-semibold ${config ? config.color : 'text-muted-foreground'}`}>
                      <span className="inline-flex items-center gap-1">
                        {rank}
                        {isTied && (
                          <span className="text-[10px] font-medium text-muted-foreground" title="같은 점수는 먼저 달성한 기록이 앞섭니다">
                            =
                          </span>
                        )}
                      </span>
                    </TableCell>
                    <TableCell className="font-medium w-full max-w-0 sm:w-auto sm:max-w-none text-foreground">
                      <div className="flex items-center gap-2 min-w-0">
                        <Avatar url={record.avatarUrl} nickname={record.nickname} />
                        <span className="truncate">{record.nickname}</span>
                      </div>
                    </TableCell>
                    <TableCell className="text-right font-semibold text-foreground tabular-nums">
                      {record.score.toLocaleString()}
                    </TableCell>
                    <TableCell className="text-right text-muted-foreground text-xs hidden sm:table-cell">
                      <time dateTime={record.date} title={formatRecordDate(record.date)}>
                        {formatDate(record.date)}
                      </time>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* 기록 변경 다이얼로그 (관리자 전용) */}
      {editingRecord && (
        <Dialog open onOpenChange={handleCloseEditDialog}>
          <DialogContent className="sm:max-w-lg p-6 space-y-6">
            <DialogHeader className="space-y-2">
              <DialogTitle className="text-xl font-bold">기록 수정</DialogTitle>
              <DialogDescription className="text-sm text-muted-foreground">
                {editingRecord.nickname}님의 기록을 수정합니다.
              </DialogDescription>
            </DialogHeader>
            
            <div className="space-y-5">
              {/* 닉네임 입력 */}
              <div className="space-y-2">
                <label htmlFor="nickname-input" className="text-sm font-semibold text-foreground block">
                  닉네임
                </label>
                <Input
                  id="nickname-input"
                  type="text"
                  value={editNickname}
                  onChange={(e) => setEditNickname(e.target.value)}
                  placeholder="닉네임을 입력하세요"
                  disabled={updating}
                  className="w-full"
                />
                <p className="text-xs text-muted-foreground">
                  현재: {editingRecord.nickname}
                </p>
              </div>

              {/* 점수 입력 */}
              <div className="space-y-2">
                <label htmlFor="score-input" className="text-sm font-semibold text-foreground block">
                  점수
                </label>
                <Input
                  id="score-input"
                  type="number"
                  min="0"
                  value={editScore}
                  onChange={(e) => setEditScore(e.target.value)}
                  placeholder="점수를 입력하세요"
                  disabled={updating}
                  className="w-full"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !updating) {
                      handleUpdateRecord();
                    }
                  }}
                />
                <p className="text-xs text-muted-foreground">
                  현재: {editingRecord.score.toLocaleString()}
                </p>
              </div>
            </div>

            {editError && (
              <p role="alert" className="text-sm text-destructive">
                {editError}
              </p>
            )}

            <div className="flex flex-col sm:flex-row gap-3 pt-4 border-t border-border/60">
              <Button
                variant="outline"
                onClick={handleCloseEditDialog}
                disabled={updating}
                className="flex-1 min-h-[44px]"
              >
                취소
              </Button>
              <Button
                onClick={handleUpdateRecord}
                disabled={updating}
                className="flex-1 min-h-[44px]"
              >
                {updating ? '변경 중' : '변경하기'}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
