package com.peaksneaker.repository;

import com.peaksneaker.entity.AdminAuditLog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface AdminAuditLogRepository extends JpaRepository<AdminAuditLog, Long>, JpaSpecificationExecutor<AdminAuditLog> {

    long countByStatus(String status);

    @Query("SELECT l.module, COUNT(l) FROM AdminAuditLog l GROUP BY l.module")
    List<Object[]> countGroupedByModule();

    @Query("SELECT DISTINCT l.actorEmail FROM AdminAuditLog l WHERE l.actorEmail IS NOT NULL AND l.actorEmail <> '' ORDER BY l.actorEmail ASC")
    List<String> findDistinctActorEmails();
}
