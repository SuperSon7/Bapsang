package com.bapsang.backend.user.repository;

import com.bapsang.backend.user.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

/**
 * @author vani
 * @since 10/13/25
 */
@Repository
public interface UserRepository extends JpaRepository<User, String> {
    boolean existsByNickname(String nickname);

}
